import { NextResponse } from 'next/server';
import { signIn } from '@/backend/services/auth';
import { storeActiveToken, logAuthEvent } from '@/backend/lib/session';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: 'Email and password are required', code: 'MISSING_FIELDS' },
        { status: 400 }
      );
    }

    const { data, error } = await signIn(email, password);

    if (error) {
      await logAuthEvent('failed_attempt');
      return NextResponse.json(
        { success: false, error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' },
        { status: 401 }
      );
    }

    if (!data.user) {
      return NextResponse.json(
        { success: false, error: 'Authentication failed. Please try again.', code: 'AUTH_FAILED' },
        { status: 401 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // Query user profile & superadmin check concurrently to eliminate sequential network latency
    const [isSuperAdmin, userResult] = await Promise.all([
      isSuperAdminEmail(cleanEmail),
      supabaseAdmin
        .from('users')
        .select('id, email, email_verified, role, organization_id, first_login_done, startup_type')
        .or(`id.eq.${data.user.id},email.ilike.${cleanEmail}`)
        .limit(1)
        .maybeSingle(),
    ]);

    let userData: any = userResult.data;
    let userError: any = userResult.error;
    if (userError && (userError as any).code === '42703') {
      const retry = await supabaseAdmin
        .from('users')
        .select('id, email, email_verified, role, organization_id')
        .or(`id.eq.${data.user.id},email.ilike.${cleanEmail}`)
        .limit(1)
        .maybeSingle();
      userData = retry.data;
      userError = retry.error;
    }

    // Auto-provision missing public.users record for authenticated Supabase user
    if (!userData && data.user) {
      const resolvedRole = isSuperAdmin
        ? 'super-admin'
        : (data.user.user_metadata?.role || data.user.user_metadata?.selected_role || null);

      const fullName =
        data.user.user_metadata?.full_name ||
        data.user.user_metadata?.name ||
        data.user.user_metadata?.founder_name ||
        cleanEmail.split('@')[0] ||
        'User';

      const insertPayload: Record<string, any> = {
        id: data.user.id,
        email: cleanEmail,
        full_name: fullName,
        first_name: fullName.split(' ')[0] || fullName,
        role: resolvedRole,
        email_verified: Boolean(data.user.email_confirmed_at || isSuperAdmin),
      };

      const { data: createdUser, error: insertUserErr } = await supabaseAdmin
        .from('users')
        .insert(insertPayload)
        .select('id, email, email_verified, role, organization_id')
        .maybeSingle();

      if (insertUserErr) {
        console.warn('Auto-provisioning user insert notice:', insertUserErr);
        const { data: fetchedAfterInsert } = await supabaseAdmin
          .from('users')
          .select('id, email, email_verified, role, organization_id')
          .ilike('email', cleanEmail)
          .maybeSingle();
        userData = fetchedAfterInsert || (insertPayload as any);
      } else {
        userData = createdUser || (insertPayload as any);
      }
    }

    if (!userData) {
      console.error('User not found:', userError);
      return NextResponse.json(
        { success: false, error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' },
        { status: 401 }
      );
    }

    // Super Admin bypasses incubator organization requirement

    let orgData: any = null;
    const userRole = (isSuperAdmin ? 'super-admin' : (userData.role || '')).toLowerCase();
    const isIncubatorStaff = userRole === 'admin' || userRole === 'incubator_admin' || userRole === 'incubator' || userRole === 'pending_incubator';

    // Only incubator staff own/manage organizations; startups do NOT receive incubator organizations
    if (!isSuperAdmin && isIncubatorStaff) {
      if (userData.organization_id) {
        const { data: oData } = await supabaseAdmin
          .from('organizations')
          .select('id, slug, name, founder_name, founder_email, is_verified, subscription_tier, billing_cycle, subscription_status, status, block_reason')
          .eq('id', userData.organization_id)
          .maybeSingle();

        orgData = oData;
      } else {
        // Fallback: lookup incubator by auth_user_id or founder_email in a single query
        const { data: oDataFallback } = await supabaseAdmin
          .from('organizations')
          .select('id, slug, name, founder_name, founder_email, is_verified, subscription_tier, billing_cycle, subscription_status, status, block_reason')
          .or(`auth_user_id.eq.${data.user.id},founder_email.ilike.${cleanEmail}`)
          .limit(1)
          .maybeSingle();

        if (oDataFallback) {
          orgData = oDataFallback;
          supabaseAdmin.from('users').update({ organization_id: orgData.id }).eq('id', userData.id).then();
        }
      }
    }

    // Auto-resolve role from active organization, user metadata, or admitted startup
    if (!isSuperAdmin && !userData.role) {
      if (orgData?.id) {
        userData.role = 'admin';
        await supabaseAdmin.from('users').update({ role: 'admin' }).eq('id', userData.id);
      } else if (data.user.user_metadata?.role) {
        userData.role = data.user.user_metadata.role;
        await supabaseAdmin.from('users').update({ role: userData.role }).eq('id', userData.id);
      } else if (email) {
        const { data: startupCheck } = await supabaseAdmin
          .from('startups')
          .select('id')
          .or(`founder_id.eq.${data.user.id},founder_email.ilike.${email.trim()}`)
          .limit(1)
          .maybeSingle();

        if (startupCheck) {
          userData.role = 'startup';
          await supabaseAdmin.from('users').update({ role: 'startup' }).eq('id', userData.id);
        }
      }
    }

    // Enforce organization block check for all non-super-admin users (admin, staff, founders, mentors)
    if (!isSuperAdmin) {
      let checkOrgId: string | null = orgData?.id || userData.organization_id || null;
      if (!checkOrgId) {
        const { data: ownedOrg } = await supabaseAdmin
          .from('organizations')
          .select('id')
          .or(`auth_user_id.eq.${data.user.id},founder_email.ilike.${cleanEmail}`)
          .limit(1)
          .maybeSingle();
        if (ownedOrg?.id) {
          checkOrgId = ownedOrg.id;
        } else {
          const { data: stOrg } = await supabaseAdmin
            .from('startups')
            .select('organization_id')
            .or(`founder_id.eq.${data.user.id},founder_email.ilike.${cleanEmail}`)
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle();
          if (stOrg?.organization_id) checkOrgId = stOrg.organization_id;
        }
      }

      if (checkOrgId) {
        const blockedOrg =
          orgData && orgData.id === checkOrgId
            ? orgData
            : (
                await supabaseAdmin
                  .from('organizations')
                  .select('status, subscription_status, block_reason')
                  .eq('id', checkOrgId)
                  .maybeSingle()
              ).data;
        const isOrgBlocked =
          blockedOrg?.status?.toLowerCase() === 'blocked' ||
          blockedOrg?.subscription_status?.toLowerCase() === 'blocked';
        if (isOrgBlocked) {
          if (data.session?.access_token) {
            await supabaseAdmin.auth.admin.signOut(data.session.access_token).catch(() => {});
          }
          const reason = blockedOrg?.block_reason || 'No reason provided';
          const blockedRes = NextResponse.json(
            {
              success: false,
              code: 'ORG_BLOCKED',
              block_reason: reason,
              error: `Your organization has been blocked. Reason: ${reason}. Please contact support.`,
            },
            { status: 403 }
          );
          blockedRes.cookies.set('refresh_token', '', { path: '/', maxAge: 0 });
          blockedRes.cookies.set('sb-access-token', '', { path: '/', maxAge: 0 });
          return blockedRes;
        }
      }
    }

    // Check if email is verified (using users table, not organizations table)
    if (!isSuperAdmin && !userData.email_verified) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please verify your email first',
          code: 'EMAIL_NOT_VERIFIED',
          user_id: userData.id,
        },
        { status: 403 }
      );
    }

    // Check if user has selected a role
    if (!isSuperAdmin && !userData.role) {
      const roleRes = NextResponse.json(
        {
          success: false,
          error: 'Please select your role first',
          code: 'ROLE_NOT_SELECTED',
          user_id: userData.id,
          next_step: '/auth/choose-role',
          session: data.session
            ? {
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
              }
            : null,
        },
        { status: 403 }
      );
      if (data.session?.access_token && data.session?.refresh_token) {
        roleRes.cookies.set('refresh_token', data.session.refresh_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 7 * 24 * 60 * 60,
          path: '/',
        });
        roleRes.cookies.set('sb-access-token', data.session.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 7 * 24 * 60 * 60,
          path: '/',
        });
      }
      return roleRes;
    }

    // Calculate immediate redirect target server-side to avoid client-side waterfalls
    let redirectTo = '/programs/preincubator/status';
    let acceptedOrgId: string | null = null;

    if (isSuperAdmin || userRole === 'super-admin' || userRole === 'super_admin') {
      redirectTo = '/super-admin/dashboard';
    } else if (userRole === 'admin' || userRole === 'incubator_admin' || userRole === 'incubator') {
      redirectTo = orgData?.id ? `/incubator?org=${orgData.id}` : '/incubator';
    } else if (userRole === 'pending_incubator') {
      redirectTo = orgData?.id ? `/incubator?org=${orgData.id}` : '/auth/incubator-plans';
    } else if (userRole === 'investor') {
      const { data: invProfile } = await supabaseAdmin
        .from('investor_profiles')
        .select('id, status')
        .eq('user_id', data.user.id)
        .maybeSingle();
      redirectTo =
        invProfile?.id && invProfile.status === 'approved'
          ? `/investor/${invProfile.id}/dashboard`
          : '/investor/onboarding';
    } else if (userRole === 'mentor') {
      const { data: existingMentor } = await supabaseAdmin
        .from('mentors')
        .select('id')
        .eq('user_id', userData.id)
        .is('deleted_at', null)
        .maybeSingle();
      redirectTo = existingMentor ? '/mentor/dashboard' : '/mentor/application-form';
    } else {
      // Check if founder email has dashboard-assigned startups
      const [allStartupsRes, assignedAppsRes] = await Promise.all([
        supabaseAdmin
          .from('startups')
          .select('id, organization_id, admission_status, track, status, is_active, founder_id, founder_email')
          .or(`founder_id.eq.${data.user.id},founder_email.ilike.${cleanEmail}`)
          .is('deleted_at', null)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('applications')
          .select('id, startup_id')
          .ilike('applicant_email', cleanEmail)
          .or('admission_status.eq.dashboard_assigned,form_data->>dashboard_access_granted.eq.true'),
      ]);

      let allStartups: any[] = allStartupsRes.data || [];
      if (allStartupsRes.error && (allStartupsRes.error as any).code === '42703') {
        const retryStartups = await supabaseAdmin
          .from('startups')
          .select('id, organization_id, track, status, is_active, founder_id, founder_email')
          .or(`founder_id.eq.${data.user.id},founder_email.ilike.${cleanEmail}`)
          .is('deleted_at', null)
          .order('created_at', { ascending: false });
        allStartups = retryStartups.data || [];
      }

      const assignedAppIds = new Set((assignedAppsRes.data || []).map((a: any) => a.startup_id).filter(Boolean));
      const assignedStartups = allStartups.filter(
        (s: any) => s.admission_status === 'dashboard_assigned' || assignedAppIds.has(s.id)
      );

      if (assignedStartups.length >= 2) {
        redirectTo = '/choose-startup';
      } else if (assignedStartups.length === 1) {
        redirectTo = '/startup/dashboard';
        acceptedOrgId = assignedStartups[0].organization_id || null;
      } else {
        const { data: latestApp } = await supabaseAdmin
          .from('applications')
          .select('id, status, admission_status, application_type, organization_id, form_data')
          .ilike('applicant_email', cleanEmail)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestApp) {
          const appStatus = String(latestApp.status || '').toLowerCase();
          const appType = String(latestApp.application_type || '').toLowerCase();
          const isIncubatorApp = appType.includes('incubator') && !appType.includes('pre');
          const isDashboardAssigned =
            latestApp.admission_status === 'dashboard_assigned' ||
            latestApp.form_data?.dashboard_access_granted === true;

          if (isDashboardAssigned) {
            redirectTo = '/startup/dashboard';
            acceptedOrgId = latestApp.organization_id || null;
          } else if (appStatus === 'draft') {
            redirectTo = isIncubatorApp ? '/programs/incubator' : '/programs/preincubator';
          } else {
            redirectTo = `/programs/${isIncubatorApp ? 'incubator' : 'preincubator'}/status?id=${latestApp.id}`;
          }
        } else {
          const firstTrack = String(allStartups[0]?.track || '').toLowerCase();
          const isInc = firstTrack.includes('incubator') && !firstTrack.includes('pre');
          redirectTo = `/programs/${isInc ? 'incubator' : 'preincubator'}/status`;
        }
      }
    }

    const isFirstLoginPending =
      userData?.first_login_done === false ||
      data.user?.user_metadata?.first_login_done === false;

    if (isFirstLoginPending) {
      redirectTo = '/auth/reset-password?forced=1';
    }

    const response = NextResponse.json(
      {
        success: true,
        message: 'Login successful',
        redirect_to: redirectTo,
        accepted_organization_id: acceptedOrgId,
        user: {
          id: data.user.id,
          email: data.user.email,
          role: isSuperAdmin ? 'super-admin' : userData.role,
          first_login_done: !isFirstLoginPending,
          founder_name: orgData?.founder_name || data.user.user_metadata?.full_name || 'Administrator',
        },
        session: data.session
          ? {
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
            }
          : null,
        organization: orgData
          ? {
              id: orgData.id,
              slug: orgData.slug,
              name: orgData.name,
              founder_name: orgData.founder_name,
              founder_email: orgData.founder_email,
              is_verified: orgData.is_verified,
              subscription_tier: orgData.subscription_tier || null,
              billing_cycle: orgData.billing_cycle || null,
              subscription_status: orgData.subscription_status || null,
            }
          : null,
      },
      { status: 200 }
    );

    if (data.session) {
      const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
      const userAgent = req.headers.get('user-agent') || 'Unknown';

      // Update local memory session synchronously & record Redis/audit trail asynchronously without blocking login
      storeActiveToken(data.user.id, data.session.access_token, data.session.refresh_token, ip, userAgent).catch(() => {});
      logAuthEvent('login', data.user.id).catch(() => {});
      supabaseAdmin
        .from('users')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', userData.id)
        .then();

      // Set httpOnly refresh cookie
      response.cookies.set('refresh_token', data.session.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60, // 7 days
        path: '/',
      });

      // Set access token in response header for client-side access
      response.cookies.set('sb-access-token', data.session.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60,
        path: '/',
      });
      response.headers.set('x-access-token', data.session.access_token);
    }
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

    if (redirectTo === '/choose-startup') {
      response.cookies.delete('selected_startup_id');
      response.cookies.set('selected_startup_id', '', { path: '/', maxAge: 0 });
    }

    return response;
  } catch (err: any) {
    console.error('Login error:', err);
    return NextResponse.json(
      { success: false, error: 'An error occurred during login', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
}
