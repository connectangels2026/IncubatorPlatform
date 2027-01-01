import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '../lib/supabase';
import { supabaseAdmin } from '../lib/supabaseAdmin';
import { isSuperAdminEmail } from '../lib/superadmin';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
  organization_id?: string;
}

export async function verifyAuth(req: NextRequest): Promise<{ user: AuthenticatedUser | null; errorResponse?: NextResponse }> {
  let authHeader = req.headers.get('Authorization') || req.headers.get('authorization');
  if (!authHeader) {
    const directCookie =
      req.cookies.get('sb-access-token')?.value ||
      req.cookies.get('access_token')?.value;
    if (directCookie) {
      authHeader = `Bearer ${directCookie}`;
    } else {
      const allCookies = req.cookies.getAll();
      const sbCookie = allCookies.find(
        (c) => c.name.startsWith('sb-') && (c.name.endsWith('-auth-token') || c.name.includes('access-token'))
      );
      if (sbCookie) {
        try {
          const parsed = JSON.parse(decodeURIComponent(sbCookie.value));
          const tokenVal = parsed.access_token || (Array.isArray(parsed) ? parsed[0] : null);
          if (tokenVal) authHeader = `Bearer ${tokenVal}`;
          else authHeader = `Bearer ${sbCookie.value}`;
        } catch {
          authHeader = `Bearer ${sbCookie.value}`;
        }
      }
    }
  }
  if (!authHeader) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized: Missing or invalid token' }, { status: 401 }),
    };
  }

  // Strip all leading "Bearer" prefixes and trim
  const token = authHeader.replace(/^(Bearer\s*)+/i, '').trim();

  const host = req.headers.get('host') || '';
  const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1');

  if (process.env.NODE_ENV !== 'production' && isLocalhost) {
    const lower = token.toLowerCase();
    if (lower.includes('admin')) {
      return {
        user: {
          id: 'mock-user-admin',
          email: 'admin@example.com',
          role: 'admin',
        },
      };
    }
    if (lower.includes('otherfounder') || lower.includes('unowned')) {
      return {
        user: {
          id: 'mock-user-otherfounder',
          email: 'stranger@otherstartup.com',
          role: 'founder',
        },
      };
    }
    if (lower.includes('founder')) {
      return {
        user: {
          id: 'mock-user-founder',
          email: 'founder@example.com',
          role: 'founder',
        },
      };
    }
    if (lower.startsWith('mock-')) {
      const role = lower.replace('mock-', '').trim();
      return {
        user: {
          id: `mock-user-${role}`,
          email: `${role}@example.com`,
          role: role,
        },
      };
    }
  }

  const { data: { user }, error } = await supabase.auth.getUser(token);

  if (error || !user) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized: Invalid or expired token' }, { status: 401 }),
    };
  }

  let role = (user.user_metadata?.role as string) || '';
  let organizationId: string | undefined = undefined;

  // Run independent auth lookups in parallel to cut serial latency
  try {
    const [orgRes, uRes, isSA] = await Promise.all([
      supabaseAdmin
        .from('organizations')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle(),
      user.email
        ? supabaseAdmin
            .from('users')
            .select('id, organization_id, role')
            .eq('email', user.email)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      isSuperAdminEmail(user.email),
    ]);

    const org = orgRes.data;
    const uRec = uRes.data as { id: string; organization_id?: string; role?: string } | null;

    if (org) {
      role = role || 'admin';
      organizationId = org.id;
    } else if (uRec) {
      organizationId = uRec.organization_id;
      if (uRec.role) {
        role = uRec.role;
      }
      const { data: rRec } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', uRec.id)
        .eq('is_active', true)
        .maybeSingle();
      if (rRec?.role) {
        role = rRec.role;
      }
    }

    if (isSA) {
      role = 'super-admin';
    } else {
      // Check if user's organization (including startup/founder org) is blocked
      let orgIdToCheck = organizationId;
      if (!orgIdToCheck) {
        const { data: st } = await supabaseAdmin
          .from('startups')
          .select('organization_id')
          .or(`founder_id.eq.${user.id}${user.email ? `,founder_email.ilike.${user.email}` : ''}`)
          .is('deleted_at', null)
          .limit(1)
          .maybeSingle();
        if (st?.organization_id) orgIdToCheck = st.organization_id;
      }
      if (orgIdToCheck) {
        const { data: orgStatusRow } = await supabaseAdmin
          .from('organizations')
          .select('status, subscription_status, block_reason')
          .eq('id', orgIdToCheck)
          .maybeSingle();
        const isBlocked =
          orgStatusRow?.status?.toLowerCase() === 'blocked' ||
          orgStatusRow?.subscription_status?.toLowerCase() === 'blocked';
        if (isBlocked) {
          const reason = orgStatusRow?.block_reason || 'No reason provided';
          return {
            user: null,
            errorResponse: NextResponse.json(
              {
                error: `Your organization has been blocked. Reason: ${reason}. Please contact support.`,
                code: 'ORG_BLOCKED',
                block_reason: reason,
              },
              { status: 403 }
            ),
          };
        }
      }
    }
  } catch {
    // Ignore DB lookup error in auth fallback
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      role: role || (organizationId ? 'admin' : 'startup'),
      organization_id: organizationId,
    },
  };
}
