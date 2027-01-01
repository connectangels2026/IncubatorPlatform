import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export async function GET(req: NextRequest) {
  try {
    const {
      user,
      errorResponse: authError,
      profile: verifiedProfile,
      organization: verifiedOrg,
      isSuperAdmin: verifiedIsSA,
      userMetadata,
    } = await verifyAuth(req);
    if (authError) return authError;

    // Reuse profile, org, and superadmin status already fetched by verifyAuth
    let orgData: any = verifiedOrg || null;
    const userProfile: any = verifiedProfile || null;

    if (user?.id) {
      const recRole = (userProfile?.role || '').toLowerCase();
      // Fallback org lookup for incubator staff linked via public.users (not startups or mentors)
      if (!orgData && userProfile?.organization_id && !['startup', 'founder', 'mentor'].includes(recRole)) {
        const { data: org2 } = await supabaseAdmin
          .from('organizations')
          .select('id, slug, name, founder_name, founder_email, is_verified, logo_url, subscription_tier, billing_cycle, subscription_status')
          .eq('id', userProfile.organization_id)
          .maybeSingle();
        orgData = org2;
      }

      // Fallback org lookup matched by founder_email
      if (!orgData && user.email) {
        const { data: orgByEmail } = await supabaseAdmin
          .from('organizations')
          .select('id, slug, name, founder_name, founder_email, is_verified, logo_url, subscription_tier, billing_cycle, subscription_status')
          .ilike('founder_email', user.email.trim())
          .maybeSingle();
        if (orgByEmail) orgData = orgByEmail;
      }
    }

    const isSuperAdmin = typeof verifiedIsSA === 'boolean' ? verifiedIsSA : await isSuperAdminEmail(user?.email);
    const validRoles = ['startup', 'founder', 'mentor', 'incubator_admin', 'incubator', 'admin', 'pending_incubator', 'super-admin'];
    const dbRole = userProfile?.role && validRoles.includes(userProfile.role.toLowerCase()) ? userProfile.role : null;
    const userMetaRole = userMetadata?.role ?? (user as any)?.user_metadata?.role;
    const metaRole = userMetaRole && validRoles.includes(String(userMetaRole).toLowerCase()) ? userMetaRole : null;

    const resolvedRole = isSuperAdmin
      ? 'super-admin'
      : verifiedOrg
        ? (dbRole && ['admin', 'incubator_admin', 'incubator'].includes(dbRole.toLowerCase()) ? dbRole : 'incubator_admin')
        : (dbRole ?? metaRole ?? (orgData && !userProfile ? 'admin' : null));

    const cleanOrgData = orgData
      ? {
          id: orgData.id,
          slug: orgData.slug,
          name: orgData.name,
          founder_name: orgData.founder_name,
          founder_email: orgData.founder_email,
          is_verified: orgData.is_verified,
          logo_url: orgData.logo_url,
          subscription_tier: orgData.subscription_tier,
          billing_cycle: orgData.billing_cycle,
          subscription_status: orgData.subscription_status,
        }
      : null;

    return NextResponse.json(
      {
        success: true,
        user: {
          ...user,
          role: resolvedRole,
          is_super_admin: isSuperAdmin,
          must_change_password: Boolean(userProfile?.must_change_password),
          first_login_done:
            userProfile?.first_login_done !== false &&
            (userMetadata?.first_login_done ?? (user as any)?.user_metadata?.first_login_done) !== false,
          full_name: userProfile?.full_name || [userProfile?.first_name, userProfile?.last_name].filter(Boolean).join(' ') || orgData?.founder_name,
          user_table_full_name: userProfile?.full_name || [userProfile?.first_name, userProfile?.last_name].filter(Boolean).join(' ') || null,
          founder_name: orgData?.founder_name || userProfile?.full_name,
        },
        organization: cleanOrgData,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' },
      }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

