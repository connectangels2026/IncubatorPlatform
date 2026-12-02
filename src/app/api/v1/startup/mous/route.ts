import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { StartupService } from '@/backend/services/startupService';

export const dynamic = 'force-dynamic';

const BUCKET = 'mous';
const isUuid = (v?: string | null) =>
  Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v));

async function resolveSessionStartupId(req: NextRequest, user: any): Promise<string | null> {
  if (!user?.id && !user?.email) return null;
  const emailLower = (user.email || '').trim().toLowerCase();
  const requestedId = req.nextUrl.searchParams.get('startup_id');
  const selectedCookieId = req.cookies.get('selected_startup_id')?.value;

  const clauses: string[] = [];
  if (isUuid(user.id)) {
    clauses.push(`founder_id.eq.${user.id}`);
    clauses.push(`created_by.eq.${user.id}`);
  }
  if (emailLower) {
    clauses.push(`founder_email.ilike.${emailLower}`);
    clauses.push(`email.ilike.${emailLower}`);
  }
  const ownerFilter = clauses.join(',');

  if (requestedId && isUuid(requestedId)) {
    if (ownerFilter) {
      const { data: owned } = await supabaseAdmin
        .from('startups')
        .select('id')
        .eq('id', requestedId)
        .or(ownerFilter)
        .is('deleted_at', null)
        .maybeSingle();
      if (owned?.id) return owned.id;
    }
    const role = (user.role || '').toLowerCase();
    const isStaff =
      role === 'super-admin' ||
      role === 'super_admin' ||
      role.includes('admin') ||
      role.includes('incubator') ||
      Boolean(user.organization_id);
    if (isStaff) {
      const { data: orgSt } = await supabaseAdmin
        .from('startups')
        .select('id, organization_id')
        .eq('id', requestedId)
        .is('deleted_at', null)
        .maybeSingle();
      if (orgSt?.id && (!user.organization_id || !orgSt.organization_id || orgSt.organization_id === user.organization_id)) {
        return orgSt.id;
      }
    }
  }

  if (selectedCookieId && isUuid(selectedCookieId) && ownerFilter) {
    const { data: sel } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('id', selectedCookieId)
      .or(ownerFilter)
      .is('deleted_at', null)
      .maybeSingle();
    if (sel?.id) return sel.id;
  }

  if (ownerFilter) {
    const { data: fb } = await supabaseAdmin
      .from('startups')
      .select('id')
      .or(ownerFilter)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (fb?.id) return fb.id;
  }

  const me = await StartupService.getStartup('me', user).catch(() => null);
  return me?.id || null;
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

    const startupId = await resolveSessionStartupId(req, user);
    if (!startupId) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { data: rows, error } = await supabaseAdmin
      .from('mous')
      .select('*')
      .eq('startup_id', startupId)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const orgIds = new Set<string>();
    for (const r of rows || []) {
      if (r.party_a_id) orgIds.add(r.party_a_id);
      if (r.party_b_id) orgIds.add(r.party_b_id);
    }

    const { data: orgs } = orgIds.size
      ? await supabaseAdmin.from('organizations').select('id, name').in('id', Array.from(orgIds))
      : { data: [] as any[] };

    const orgMap = new Map((orgs || []).map((o: any) => [o.id, o.name]));

    const enriched = await Promise.all(
      (rows || []).map(async (r: any) => {
        const partnerName =
          orgMap.get(r.party_b_id) ||
          orgMap.get(r.party_a_id) ||
          (r.type === 'investor' ? 'Investor' : 'Incubator');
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
