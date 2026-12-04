import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const LEGAL_BUCKET = 'legal-docs';
const SIGNED_URL_EXPIRES_IN = 3600; // 1 hour

async function resolveSessionIncubatorId(user: any): Promise<string | null> {
  if (user?.organization_id) {
    return user.organization_id;
  }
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
  return null;
}

async function notifyPolicyPublished(incubatorId: string, policyDoc: { id: string; title: string }) {
  try {
    const [{ data: startups }, { data: mentors }] = await Promise.all([
      supabaseAdmin
        .from('startups')
        .select('founder_id')
        .eq('organization_id', incubatorId)
        .is('deleted_at', null),
      supabaseAdmin
        .from('mentors')
        .select('user_id')
        .eq('organization_id', incubatorId)
        .is('deleted_at', null),
    ]);

    const recipientIds = new Set<string>();
    (startups || []).forEach((s: any) => {
      if (s?.founder_id) recipientIds.add(s.founder_id);
    });
    (mentors || []).forEach((m: any) => {
      if (m?.user_id) recipientIds.add(m.user_id);
    });

    if (recipientIds.size === 0) return;

    const notifications = Array.from(recipientIds).map((recipientId) => ({
      organization_id: incubatorId,
      recipient_id: recipientId,
      title: `New policy: ${policyDoc.title}`,
      message: `A policy has been published or updated: ${policyDoc.title}`,
      notification_type: 'policy_published',
      related_entity_type: 'legal_document',
      related_entity_id: policyDoc.id,
    }));

    await supabaseAdmin.from('notifications').insert(notifications);
  } catch (err) {
    console.error('[Legal] Failed to notify policy published:', err);
  }
}

function extractLegalBucketPath(fileUrl?: string | null): string | null {
  if (!fileUrl) return null;
  if (fileUrl.startsWith('data:') || fileUrl.startsWith('blob:')) return null;
  const marker = `/${LEGAL_BUCKET}/`;
  const idx = fileUrl.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(fileUrl.slice(idx + marker.length).split('?')[0]);
  }
  if (!fileUrl.startsWith('http://') && !fileUrl.startsWith('https://')) {
    return fileUrl.split('?')[0];
  }
  return null;
}

async function signLegalFileUrl(fileUrl?: string | null, expiresIn = SIGNED_URL_EXPIRES_IN): Promise<string | null> {
  if (!fileUrl) return null;
  const storagePath = extractLegalBucketPath(fileUrl);
  if (!storagePath) return fileUrl;
  const { data } = await supabaseAdmin.storage
    .from(LEGAL_BUCKET)
    .createSignedUrl(storagePath, expiresIn);
  return data?.signedUrl || fileUrl;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const type = req.nextUrl.searchParams.get('type');
    const status = req.nextUrl.searchParams.get('status');
    const search = req.nextUrl.searchParams.get('search')?.trim();

    let query = supabaseAdmin
      .from('legal_documents')
      .select('*')
      .eq('incubator_id', incubatorId)
      .order('created_at', { ascending: false });

    if (type) query = query.eq('type', type);
    if (status && status !== 'all') query = query.ilike('status', status);
    if (search) {
      query = query.or(`title.ilike.%${search}%,party_name.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const signedRows = await Promise.all(
      (data || []).map(async (row: any) => {
        const signedFileUrl = await signLegalFileUrl(row.file_url);
        let partyName = row.party_name;
        if ((row.type === 'trademark' || row.type === 'copyright') && typeof partyName === 'string' && partyName.startsWith('{')) {
          try {
            const parsed = JSON.parse(partyName);
            if (parsed.logoUrl) {
              parsed.logoUrl = await signLegalFileUrl(parsed.logoUrl);
              partyName = JSON.stringify(parsed);
            }
            if (parsed.receiptUrl) {
              parsed.receiptUrl = await signLegalFileUrl(parsed.receiptUrl);
              partyName = JSON.stringify(parsed);
            }
          } catch {
            // Keep original party_name
          }
        }
        return {
          ...row,
          file_url: signedFileUrl,
          party_name: partyName,
        };
      })
    );

    const policyIds = signedRows.filter((r) => r.type === 'policy').map((r) => r.id);
    if (policyIds.length > 0) {
      const { data: acceptances } = await supabaseAdmin
        .from('policy_acceptances')
        .select('policy_id, version')
        .in('policy_id', policyIds);

      if (acceptances && acceptances.length > 0) {
        const countByKey = new Map<string, number>();
        for (const acc of acceptances) {
          const key = `${acc.policy_id}::${acc.version || 'v1.0'}`;
          countByKey.set(key, (countByKey.get(key) || 0) + 1);
        }
        for (const row of signedRows) {
          if (row.type === 'policy') {
            const key = `${row.id}::${row.reg_number || 'v1.0'}`;
            (row as any).acceptance_count = countByKey.get(key) || 0;
          }
        }
      }
    }

    return NextResponse.json({ success: true, data: signedRows });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const contentType = req.headers.get('content-type') || '';
    let title = '';
    let partyName = '';
    let type = 'mou';
    let status = 'Draft';
    let startDate: string | null = null;
    let expiryDate: string | null = null;
    let regNumber: string | null = null;
    let startupId: string | null = null;
    let storedPathOrUrl: string | null = null;
    let uploadOnly = false;
    let file: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      title = String(formData.get('title') || '').trim();
      partyName = String(formData.get('party_name') || '').trim();
      type = String(formData.get('type') || 'mou').trim();
      status = String(formData.get('status') || 'Draft').trim();
      startDate = (formData.get('start_date') as string) || null;
      expiryDate = (formData.get('expiry_date') as string) || null;
      regNumber = (formData.get('reg_number') as string) || null;
      startupId = (formData.get('startup_id') as string) || null;
      uploadOnly = formData.get('upload_only') === 'true';
      const f = formData.get('file');
      if (f && typeof f === 'object' && 'arrayBuffer' in f && f.size > 0) {
        file = f as File;
      }
    } else {
      const body = await req.json();
      title = String(body.title || '').trim();
      partyName = String(body.party_name || '').trim();
      type = String(body.type || 'mou').trim();
      status = String(body.status || 'Draft').trim();
      startDate = body.start_date || null;
      expiryDate = body.expiry_date || null;
      regNumber = body.reg_number || null;
      startupId = body.startup_id || null;
      storedPathOrUrl = body.file_url || null;
    }

    if (file) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${incubatorId}/${Date.now()}_${safeName}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const { error: uploadErr } = await supabaseAdmin.storage
        .from(LEGAL_BUCKET)
        .upload(path, buffer, {
          contentType: file.type || 'application/pdf',
          upsert: false,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `File upload failed: ${uploadErr.message}` },
          { status: 500 }
        );
      }

      storedPathOrUrl = path;
    }

    if (uploadOnly) {
      const signedUrl = await signLegalFileUrl(storedPathOrUrl, 60 * 60 * 24 * 7);
      return NextResponse.json({
        success: true,
        file_url: signedUrl,
        file_path: storedPathOrUrl,
      });
    }

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('legal_documents')
      .insert({
        incubator_id: incubatorId,
        startup_id: startupId || null,
        type,
        title,
        party_name: partyName || null,
        status,
        file_url: storedPathOrUrl,
        start_date: startDate || null,
        expiry_date: expiryDate || null,
        reg_number: regNumber || null,
      })
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    if (inserted.type === 'policy' && inserted.status === 'Published') {
      await notifyPolicyPublished(incubatorId, inserted);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...inserted,
          file_url: await signLegalFileUrl(inserted.file_url),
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

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const body = await req.json();
    const id = body.id;
    if (!id) {
      return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });
    }

    const { data: prev } = await supabaseAdmin
      .from('legal_documents')
      .select('id, type, status, reg_number')
      .eq('id', id)
      .eq('incubator_id', incubatorId)
      .maybeSingle();

    const patch: Record<string, any> = {};
    if (body.status !== undefined) patch.status = body.status;
    if (body.title !== undefined) patch.title = body.title;
    if (body.party_name !== undefined) patch.party_name = body.party_name;
    if (body.reg_number !== undefined) patch.reg_number = body.reg_number;
    if (body.file_url !== undefined) patch.file_url = body.file_url;

    const { data, error } = await supabaseAdmin
      .from('legal_documents')
      .update(patch)
      .eq('id', id)
      .eq('incubator_id', incubatorId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (
      data.type === 'policy' &&
      data.status === 'Published' &&
      (prev?.status !== 'Published' || prev?.reg_number !== data.reg_number)
    ) {
      await notifyPolicyPublished(incubatorId, data);
    }

    return NextResponse.json({
      success: true,
      data: {
        ...data,
        file_url: await signLegalFileUrl(data.file_url),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('legal_documents')
      .delete()
      .eq('id', id)
      .eq('incubator_id', incubatorId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
