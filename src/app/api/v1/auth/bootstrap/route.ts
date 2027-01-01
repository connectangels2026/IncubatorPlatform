import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const t0 = Date.now();
  try {
    const { user, errorResponse, profile, organization } = await verifyAuth(req);
    if (errorResponse || !user) return errorResponse!;

    const emailLower = (user.email || '').trim().toLowerCase();
    const founderFilter = emailLower
      ? `founder_id.eq.${user.id},founder_email.ilike.${emailLower}`
      : `founder_id.eq.${user.id}`;

    // Single parallel batch reusing the profile already fetched by verifyAuth
    const [mentorRes, investorRes, startupsRes, latestAppRes] = await Promise.all([
      supabaseAdmin
        .from('mentors')
        .select('id, organization_id')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .maybeSingle(),
      supabaseAdmin
        .from('investor_profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabaseAdmin
        .from('startups')
        .select('id, organization_id, track')
        .or(founderFilter)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(2),
      emailLower
        ? supabaseAdmin
            .from('applications')
            .select('id, application_type, status, admission_status, form_data')
            .ilike('applicant_email', emailLower)
            .is('deleted_at', null)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const rawProfileRole = (profile?.role || user.role || '').toLowerCase();
    const role =
      organization?.id && !['super-admin', 'super_admin', 'admin', 'incubator_admin', 'incubator'].includes(rawProfileRole)
        ? 'incubator_admin'
        : rawProfileRole;
    const orgId = organization?.id || profile?.organization_id || user.organization_id || null;
    const firstLoginDone = profile?.first_login_done !== false;
    const startups = startupsRes.data || [];
    const latestApp: any = latestAppRes.data || null;

    let redirectTo = '/auth/choose-role';

    const orgStartups = startups.filter((s: any) => Boolean(s.organization_id));
    if (!firstLoginDone) {
      redirectTo = '/auth/reset-password?forced=1';
    } else if (emailLower === 'shadmannc0516@gmail.com' || role === 'super-admin' || role === 'super_admin') {
      redirectTo = '/super-admin/dashboard';
    } else if (role === 'admin' || role === 'incubator_admin' || role === 'incubator') {
      redirectTo = orgId ? `/incubator?org=${orgId}` : '/incubator';
    } else if (role === 'mentor') {
      redirectTo = mentorRes.data?.id ? '/mentor/dashboard' : '/mentor/application-form';
    } else if (role === 'investor') {
      redirectTo = investorRes.data?.id ? `/investor/${investorRes.data.id}/dashboard` : '/investor/onboarding';
    } else if (orgStartups.length >= 2) {
      redirectTo = '/choose-startup';
    } else if (orgStartups.length === 1) {
      redirectTo = '/startup/dashboard';
    } else if (latestApp) {
      const st = String(latestApp.status || '').toLowerCase();
      const t = String(latestApp.application_type || '').toLowerCase();
      const isIncubatorApp = t.includes('incubator') && !t.includes('pre');
      const isAdmittedOrAssigned =
        latestApp.admission_status === 'dashboard_assigned' ||
        latestApp.form_data?.dashboard_access_granted === true ||
        st === 'admitted' ||
        st === 'accepted';
      if (isAdmittedOrAssigned) {
        redirectTo = '/startup/dashboard';
      } else if (st === 'draft') {
        redirectTo = isIncubatorApp ? '/programs/incubator' : '/programs/preincubator';
      } else {
        redirectTo = `/programs/${isIncubatorApp ? 'incubator' : 'preincubator'}/status?id=${latestApp.id}`;
      }
    } else if (role === 'startup' || role === 'founder') {
      redirectTo = '/startup/application';
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        full_name: profile?.full_name || null,
        role: role || null,
        organization_id: orgId,
        first_login_done: firstLoginDone,
      },
      startup_count: startups.length,
      startup_id: startups[0]?.id || null,
      investor_id: investorRes.data?.id || null,
      redirect_to: redirectTo,
      elapsed_ms: Date.now() - t0,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Bootstrap failed' }, { status: 500 });
  }
}
