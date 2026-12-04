import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const MENTOR_ALLOWED_POLICIES = [
  'code of conduct',
  'confidentiality / nda',
  'confidentiality/nda',
  'mentor guidelines',
  'anti-harassment',
];

function isMentorAllowedPolicy(title: string, partyName?: string | null): boolean {
  const t = (title || '').trim().toLowerCase();
  let cat = '';
  if (partyName) {
    try {
      const parsed = JSON.parse(partyName);
      cat = (parsed?.category || '').trim().toLowerCase();
    } catch {
      cat = partyName.trim().toLowerCase();
    }
  }
  return MENTOR_ALLOWED_POLICIES.some(
    (allowed) => t === allowed || t.includes(allowed) || cat === allowed
  );
}

async function resolveUserIncubator(req: NextRequest, user: any): Promise<{ incubatorId: string | null; isMentor: boolean }> {
  const role = (user?.role || '').toLowerCase();
  const emailLower = (user?.email || '').trim().toLowerCase();

  if (role === 'mentor') {
    let query = supabaseAdmin
      .from('mentors')
      .select('organization_id')
      .is('deleted_at', null);

    if (user?.id && emailLower) {
      query = query.or(`user_id.eq.${user.id},email.ilike.${emailLower}`);
    } else if (user?.id) {
      query = query.eq('user_id', user.id);
    } else if (emailLower) {
      query = query.ilike('email', emailLower);
    }

    const { data: mentor } = await query.limit(1).maybeSingle();
    return {
      incubatorId: mentor?.organization_id || user?.organization_id || null,
      isMentor: true,
    };
  }

  // Startup / founder: honor selected_startup_id cookie if owned by user
  const selectedCookieId = req.cookies.get('selected_startup_id')?.value;
  const ownerFilter =
    user?.id && emailLower
      ? `founder_id.eq.${user.id},founder_email.ilike.${emailLower}`
      : user?.id
        ? `founder_id.eq.${user.id}`
        : `founder_email.ilike.${emailLower}`;

  if (selectedCookieId) {
    const { data: sel } = await supabaseAdmin
      .from('startups')
      .select('organization_id')
      .eq('id', selectedCookieId)
      .or(ownerFilter)
      .is('deleted_at', null)
      .maybeSingle();
    if (sel?.organization_id) {
      return { incubatorId: sel.organization_id, isMentor: false };
    }
  }

  const { data: st } = await supabaseAdmin
    .from('startups')
    .select('organization_id')
    .or(ownerFilter)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return {
    incubatorId: st?.organization_id || user?.organization_id || null,
    isMentor: false,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { incubatorId, isMentor } = await resolveUserIncubator(req, user);
    if (!incubatorId) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { data: policies, error } = await supabaseAdmin
      .from('legal_documents')
      .select('*')
      .eq('incubator_id', incubatorId)
      .eq('type', 'policy')
      .eq('status', 'Published')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const visiblePolicies = (policies || []).filter((p: any) =>
      isMentor ? isMentorAllowedPolicy(p.title, p.party_name) : true
    );

    const policyIds = visiblePolicies.map((p: any) => p.id);
    const acceptedMap = new Map<string, string>();
    if (policyIds.length > 0) {
      const { data: acceptances } = await supabaseAdmin
        .from('policy_acceptances')
        .select('policy_id, version, accepted_at')
        .eq('user_id', user.id)
        .in('policy_id', policyIds);

      (acceptances || []).forEach((a: any) => {
        acceptedMap.set(`${a.policy_id}::${a.version || 'v1.0'}`, a.accepted_at);
      });
    }

    const result = visiblePolicies.map((p: any) => {
      const version = p.reg_number || 'v1.0';
      const acceptedAt = acceptedMap.get(`${p.id}::${version}`) || null;
      return {
        ...p,
        version,
        accepted: Boolean(acceptedAt),
        accepted_at: acceptedAt,
      };
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
