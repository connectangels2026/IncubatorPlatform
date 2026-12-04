import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const BUCKET = 'mous';
const MAX_MOU_BYTES = 5 * 1024 * 1024; // 5MB

async function resolveSessionIncubatorId(req: NextRequest, user: any): Promise<string | null> {
  if (user?.organization_id) return user.organization_id;
  if (user?.id) {
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (org?.id) return org.id;
  }
  if (user?.email) {
    const { data: uRec } = await supabaseAdmin
      .from('users')
      .select('organization_id')
      .ilike('email', user.email)
      .maybeSingle();
    if (uRec?.organization_id) return uRec.organization_id;
  }
  return req.headers.get('x-org-id') || null;
}

async function ensureBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

async function signMouUrl(pathOrUrl?: string | null): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) return pathOrUrl;
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(pathOrUrl, 3600);
  return data?.signedUrl || null;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const collabId = req.nextUrl.searchParams.get('collab_id');

    let query = supabaseAdmin
      .from('mous')
      .select('*')
      .or(`party_a_id.eq.${incubatorId},party_b_id.eq.${incubatorId}`)
      .order('created_at', { ascending: false });

    if (collabId) {
      query = query.eq('collab_id', collabId);
    }

    const { data: rows, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const orgIds = new Set<string>();
    const startupIds = new Set<string>();
    for (const r of rows || []) {
      if (r.party_a_id) orgIds.add(r.party_a_id);
      if (r.party_b_id) orgIds.add(r.party_b_id);
      if (r.startup_id) startupIds.add(r.startup_id);
    }

    const [{ data: orgs }, { data: startups }] = await Promise.all([
      orgIds.size > 0
        ? supabaseAdmin.from('organizations').select('id, name').in('id', Array.from(orgIds))
        : Promise.resolve({ data: [] as any[] }),
      startupIds.size > 0
        ? supabaseAdmin.from('startups').select('id, startup_name, name').in('id', Array.from(startupIds))
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const orgMap = new Map((orgs || []).map((o: any) => [o.id, o.name]));
    const stMap = new Map((startups || []).map((s: any) => [s.id, s.startup_name || s.name]));

    const enriched = await Promise.all(
      (rows || []).map(async (r: any) => {
        const otherPartyId = r.party_a_id === incubatorId ? r.party_b_id : r.party_a_id;
        const partnerName =
          r.type === 'startup'
            ? stMap.get(r.startup_id || otherPartyId) || orgMap.get(otherPartyId) || r.partner_name || 'Startup'
            : orgMap.get(otherPartyId) || r.partner_name || (r.type === 'investor' ? 'Investor' : 'Partner Incubator');

        return {
          ...r,
          partner_name: partnerName,
          signed_file_url: await signMouUrl(r.file_url),
        };
      })
    );

    return NextResponse.json({ success: true, data: enriched });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const contentType = req.headers.get('content-type') || '';
    let fields: Record<string, any> = {};
    let file: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const fd = await req.formData();
      file = fd.get('file') as File | null;
      fd.forEach((v, k) => {
        if (k !== 'file') fields[k] = v;
      });
    } else {
      fields = await req.json().catch(() => ({}));
    }

    let filePath: string | null = fields.file_url || null;
    if (file && file.size > 0) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext !== 'pdf') {
        return NextResponse.json({ error: 'Only PDF files are allowed for MOU' }, { status: 400 });
      }
      if (file.size > MAX_MOU_BYTES) {
        return NextResponse.json({ error: 'MOU PDF must be 5MB or smaller' }, { status: 400 });
      }
      await ensureBucket();
      const buffer = Buffer.from(await file.arrayBuffer());
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      filePath = `${incubatorId}/${Date.now()}_${safeName}`;
      const { error: upErr } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(filePath, buffer, { contentType: 'application/pdf', upsert: true });
      if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
      }
    }

    const type = ['startup', 'incubator', 'investor'].includes(fields.type) ? fields.type : 'incubator';
    const title = (fields.title || 'MOU Agreement').trim();
    const partyAId = fields.party_a_id || incubatorId;
    const partyBId = fields.party_b_id || fields.startup_id || null;

    const insertRow: Record<string, any> = {
      type,
      title,
      file_url: filePath,
      party_a_id: partyAId,
      party_b_id: partyBId,
      startup_id: fields.startup_id || null,
      collab_id: fields.collab_id || null,
      start_date: fields.start_date || null,
      end_date: fields.end_date || null,
      status: fields.status || 'active',
      is_signed: fields.is_signed === true || fields.is_signed === 'true',
      uploaded_by: user?.id || null,
    };

    const { data: created, error } = await supabaseAdmin
      .from('mous')
      .insert(insertRow)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...created,
          signed_file_url: await signMouUrl(created.file_url),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const contentType = req.headers.get('content-type') || '';
    let fields: Record<string, any> = {};
    let file: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const fd = await req.formData();
      file = fd.get('file') as File | null;
      fd.forEach((v, k) => {
        if (k !== 'file') fields[k] = v;
      });
    } else {
      fields = await req.json().catch(() => ({}));
    }

    const mouId = fields.id;
    const collabId = fields.collab_id;
    if (!mouId && !collabId) {
      return NextResponse.json({ error: 'MOU id or collab_id is required' }, { status: 400 });
    }

    let existingQuery = supabaseAdmin
      .from('mous')
      .select('*')
      .or(`party_a_id.eq.${incubatorId},party_b_id.eq.${incubatorId}`);
    if (mouId) existingQuery = existingQuery.eq('id', mouId);
    else existingQuery = existingQuery.eq('collab_id', collabId);

    const { data: existing } = await existingQuery.limit(1).maybeSingle();
    if (!existing) {
      return NextResponse.json({ error: 'MOU not found or forbidden' }, { status: 404 });
    }

    const patch: Record<string, any> = {};
    if (fields.status) patch.status = fields.status;
    if (fields.is_signed !== undefined) {
      patch.is_signed = fields.is_signed === true || fields.is_signed === 'true';
    }

    if (file && file.size > 0) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext !== 'pdf') {
        return NextResponse.json({ error: 'Only PDF files are allowed for MOU' }, { status: 400 });
      }
      if (file.size > MAX_MOU_BYTES) {
        return NextResponse.json({ error: 'MOU PDF must be 5MB or smaller' }, { status: 400 });
      }
      await ensureBucket();
      const buffer = Buffer.from(await file.arrayBuffer());
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${incubatorId}/${Date.now()}_${safeName}`;
      const { error: upErr } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(filePath, buffer, { contentType: 'application/pdf', upsert: true });
      if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
      }
      patch.file_url = filePath;
      patch.is_signed = true;
      patch.uploaded_by = user?.id || null;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('mous')
      .update(patch)
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        signed_file_url: await signMouUrl(updated.file_url),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
