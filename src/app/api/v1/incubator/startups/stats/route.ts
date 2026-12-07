import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function resolveSessionIncubatorId(user: any): Promise<string | null> {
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
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const quarter = req.nextUrl.searchParams.get('quarter');
    const year = req.nextUrl.searchParams.get('year');

    // Fetch incubator's full startup list (ignoring status, industry, stage, merch, search, page, limit)
    const { data: allStartups, error: stErr } = await supabaseAdmin
      .from('startups')
      .select('id, status, funding_raised, founder_email, incubation_start_date')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null);

    if (stErr) {
      return NextResponse.json({ error: stErr.message }, { status: 500 });
    }

    // Apply ONLY Q/year filter if selected
    const filtered = (allStartups || []).filter((s: any) => {
      const incDate = String(s.incubation_start_date || '').slice(0, 10);
      if (year && year !== 'ALL' && !incDate.startsWith(year)) return false;
      if (quarter && quarter !== 'ALL') {
        const q = Number(String(quarter).replace(/\D/g, ''));
        const month = Number(incDate.slice(5, 7));
        if (!month || Math.floor((month - 1) / 3) + 1 !== q) return false;
      }
      return true;
    });

    const totalStartups = filtered.length;
    const activeStartups = filtered.filter((s: any) => String(s.status || '').toLowerCase() === 'active').length;
    const graduatedCount = filtered.filter((s: any) => {
      const st = String(s.status || '').toLowerCase();
      return st === 'graduated' || st === 'exited';
    }).length;
    const graduationRate = totalStartups > 0 ? Math.round((graduatedCount / totalStartups) * 100) : 0;

    const startupIds = filtered.map((s: any) => s.id);
    if (startupIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          total_startups: 0,
          active_startups: 0,
          dashboards_assigned: 0,
          capital_raised: 0,
          graduation_rate: 0,
          mentors_allocated: 0,
          investors_allocated: 0,
          co_incubation_mous: 0,
        },
      });
    }

    const [appsRes, surveysRes, mentorsRes, coincRes] = await Promise.all([
      supabaseAdmin
        .from('applications')
        .select('startup_id, applicant_email')
        .eq('organization_id', incubatorId)
        .or('admission_status.eq.dashboard_assigned,form_data->>dashboard_access_granted.eq.true'),
      supabaseAdmin
        .from('startup_surveys')
        .select('startup_id, survey_no, funding_raised')
        .in('startup_id', startupIds)
        .eq('status', 'submitted')
        .order('survey_no', { ascending: false }),
      supabaseAdmin
        .from('startup_mentors')
        .select('id', { count: 'exact', head: true })
        .in('startup_id', startupIds),
      supabaseAdmin
        .from('co_incubations')
        .select('id', { count: 'exact', head: true })
        .in('startup_id', startupIds)
        .eq('status', 'active'),
    ]);

    const assignedIds = new Set<string>();
    const assignedEmails = new Set<string>();
    (appsRes.data || []).forEach((a: any) => {
      if (a.startup_id) assignedIds.add(a.startup_id);
      if (a.applicant_email) assignedEmails.add(String(a.applicant_email).toLowerCase());
    });

    const dashboardsAssigned = filtered.filter(
      (s: any) =>
        assignedIds.has(s.id) ||
        Boolean(s.founder_email && assignedEmails.has(String(s.founder_email).toLowerCase()))
    ).length;

    const latestSurveyByStartup: Record<string, number> = {};
    (surveysRes.data || []).forEach((sv: any) => {
      if (latestSurveyByStartup[sv.startup_id] === undefined) {
        latestSurveyByStartup[sv.startup_id] = Number(sv.funding_raised) || 0;
      }
    });

    const capitalRaised = filtered.reduce((acc: number, s: any) => {
      const svVal = latestSurveyByStartup[s.id];
      const val = svVal !== undefined ? svVal : (Number(s.funding_raised) || 0);
      return acc + val;
    }, 0);

    // Optional investor_allocations / startup_investors count (fail gracefully if table absent)
    let investorsAllocated = 0;
    try {
      const { count } = await supabaseAdmin
        .from('startup_investors')
        .select('id', { count: 'exact', head: true })
        .in('startup_id', startupIds);
      investorsAllocated = count || 0;
    } catch {
      investorsAllocated = 0;
    }

    return NextResponse.json({
      success: true,
      data: {
        total_startups: totalStartups,
        active_startups: activeStartups,
        dashboards_assigned: dashboardsAssigned,
        capital_raised: capitalRaised,
        graduation_rate: graduationRate,
        mentors_allocated: mentorsRes.count || 0,
        investors_allocated: investorsAllocated,
        co_incubation_mous: coincRes.count || 0,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
