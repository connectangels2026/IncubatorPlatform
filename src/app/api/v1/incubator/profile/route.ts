import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const BUCKET = 'incubator-docs';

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

async function signOnePagerUrl(pathOrUrl?: string | null): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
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

    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('id', incubatorId)
      .maybeSingle();

    if (error || !org) {
      return NextResponse.json({ error: error?.message || 'Incubator not found' }, { status: 404 });
    }

    const signedUrl = await signOnePagerUrl(org.one_pager_url);
    return NextResponse.json({
      success: true,
      data: {
        ...org,
        signed_one_pager_url: signedUrl,
      },
    });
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

    const body = await req.json().catch(() => ({}));
    const allowed = [
      'name',
      'logo_url',
      'tagline',
      'website',
      'founded_date',
      'founder_name',
      'founder_email',
      'phone',
      'address',
      'description',
      'one_pager_url',
    ];

    const patch: Record<string, any> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) {
        patch[key] = body[key] === '' ? null : body[key];
      }
    }

    if (body.one_pager_url) {
      const now = new Date();
      const due = new Date(now);
      due.setFullYear(due.getFullYear() + 1);
      patch.one_pager_uploaded_at = now.toISOString();
      patch.renewal_due_at = due.toISOString();
    }

    patch.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabaseAdmin
      .from('organizations')
      .update(patch)
      .eq('id', incubatorId)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const signedUrl = await signOnePagerUrl(updated.one_pager_url);
    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        signed_one_pager_url: signedUrl,
      },
    });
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

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const uploadType = (formData.get('type') as string) || 'one_pager';

    if (!file) {
      return NextResponse.json({ error: 'File is required' }, { status: 400 });
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (uploadType === 'one_pager' && ext !== 'pdf') {
      return NextResponse.json({ error: 'Only PDF files are allowed for One-pager' }, { status: 400 });
    }

    await ensureBucket();
    const buffer = Buffer.from(await file.arrayBuffer());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${incubatorId}/${uploadType}/${Date.now()}_${safeName}`;

    const { error: upErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: file.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
        upsert: true,
      });

    if (upErr) {
      return NextResponse.json({ error: upErr.message }, { status: 500 });
    }

    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (uploadType === 'one_pager') {
      const now = new Date();
      const due = new Date(now);
      due.setFullYear(due.getFullYear() + 1);
      patch.one_pager_url = storagePath;
      patch.one_pager_uploaded_at = now.toISOString();
      patch.renewal_due_at = due.toISOString();
    } else if (uploadType === 'logo') {
      const { data: signedLogo } = await supabaseAdmin.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, 365 * 24 * 3600);
      patch.logo_url = signedLogo?.signedUrl || storagePath;
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('organizations')
      .update(patch)
      .eq('id', incubatorId)
      .select('*')
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    const signedUrl = await signOnePagerUrl(updated.one_pager_url);
    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        signed_one_pager_url: signedUrl,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
