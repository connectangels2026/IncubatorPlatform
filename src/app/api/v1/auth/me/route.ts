import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    let orgData: any = null;
    let userProfile: any = null;

    if (user?.id) {
      const cleanEmail = (user.email || '').trim().toLowerCase();
      const isValidUUID = (val?: string) =>
        Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

      // Run organization and user profile lookups in parallel
      const [orgRes, uByIdRes] = await Promise.all([
        supabaseAdmin
          .from('organizations')
          .select('id, slug, name, founder_name, founder_email, is_verified, logo_url, subscription_tier, billing_cycle, subscription_status')
          .eq('auth_user_id', user.id)
          .maybeSingle(),
        isValidUUID(user.id)
          ? supabaseAdmin
              .from('users')
              .select('id, organization_id, email, full_name, first_name, last_name, role, must_change_password, first_login_done')
              .eq('id', user.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      orgData = orgRes.data;
      let uRec: any = uByIdRes.data;

      if (!uRec && uByIdRes.error && (uByIdRes.error as any).code === '42703' && isValidUUID(user.id)) {
        const { data: fallbackById } = await supabaseAdmin
          .from('users')
          .select('id, organization_id, email, full_name, first_name, last_name, role, must_change_password')
          .eq('id', user.id)
          .maybeSingle();
        if (fallbackById) uRec = fallbackById;
      }

      if (user.email || user.id) {
        if (!uRec && cleanEmail) {
          const { data: byEmail, error: byEmailErr } = await supabaseAdmin
            .from('users')
            .select('id, organization_id, email, full_name, first_name, last_name, role, must_change_password, first_login_done')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (byEmail) uRec = byEmail;
          else if (byEmailErr && (byEmailErr as any).code === '42703') {
            const { data: fallbackByEmail } = await supabaseAdmin
              .from('users')
              .select('id, organization_id, email, full_name, first_name, last_name, role, must_change_password')
              .ilike('email', cleanEmail)
              .maybeSingle();
            if (fallbackByEmail) uRec = fallbackByEmail;
          }
        }

        userProfile = uRec;

        // 3. Fallback to org linked via public.users for incubator staff only (not startups or mentors)
        const recRole = (uRec?.role || '').toLowerCase();
        if (!orgData && uRec?.organization_id && !['startup', 'founder', 'mentor'].includes(recRole)) {
          const { data: org2 } = await supabaseAdmin
            .from('organizations')
            .select('id, slug, name, founder_name, founder_email, is_verified, logo_url, subscription_tier, billing_cycle, subscription_status')
            .eq('id', uRec.organization_id)
            .maybeSingle();
          orgData = org2;
        }

        // 4. Fallback to org matched by founder_email
        if (!orgData && user.email) {
          const { data: orgByEmail } = await supabaseAdmin
            .from('organizations')
            .select('id, slug, name, founder_name, founder_email, is_verified, logo_url, subscription_tier, billing_cycle, subscription_status')
            .ilike('founder_email', user.email.trim())
            .maybeSingle();
          if (orgByEmail) orgData = orgByEmail;
        }
      }
    }

    const isSuperAdmin = await isSuperAdminEmail(user?.email);
    const validRoles = ['startup', 'founder', 'mentor', 'incubator_admin', 'incubator', 'admin', 'pending_incubator', 'super-admin'];
    const dbRole = userProfile?.role && validRoles.includes(userProfile.role.toLowerCase()) ? userProfile.role : null;
    const userMetaRole = (user as any)?.user_metadata?.role;
    const metaRole = userMetaRole && validRoles.includes(String(userMetaRole).toLowerCase()) ? userMetaRole : null;

    const resolvedRole = isSuperAdmin
      ? 'super-admin'
      : (dbRole ?? metaRole ?? (orgData && !userProfile ? 'admin' : null));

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
            (user as any)?.user_metadata?.first_login_done !== false,
          full_name: userProfile?.full_name || [userProfile?.first_name, userProfile?.last_name].filter(Boolean).join(' ') || orgData?.founder_name,
          user_table_full_name: userProfile?.full_name || [userProfile?.first_name, userProfile?.last_name].filter(Boolean).join(' ') || null,
          founder_name: orgData?.founder_name || userProfile?.full_name,
        },
        organization: orgData,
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

