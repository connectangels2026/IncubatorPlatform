import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Setup supabase client for middleware
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

type NormalizedRole = 'super-admin' | 'incubator' | 'mentor' | 'startup' | 'investor' | null;

function normalizeRole(raw?: string | null): NormalizedRole {
  const r = String(raw || '').toLowerCase().trim();
  if (!r) return null;
  if (r === 'super-admin' || r === 'super_admin') return 'super-admin';
  if (['admin', 'incubator_admin', 'incubator', 'pending_incubator', 'organization', 'staff'].includes(r)) return 'incubator';
  if (r === 'mentor') return 'mentor';
  if (r === 'startup' || r === 'founder') return 'startup';
  if (r === 'investor') return 'investor';
  return null;
}

function dashboardForRole(role: NormalizedRole, orgId?: string | null, investorId?: string | null): string {
  switch (role) {
    case 'super-admin':
      return '/super-admin/dashboard';
    case 'incubator':
      return orgId ? `/incubator?org=${orgId}` : '/incubator';
    case 'mentor':
      return '/mentor/dashboard';
    case 'startup':
      return '/startup/dashboard';
    case 'investor':
      return investorId ? `/investor/${investorId}/dashboard` : '/investor/onboarding';
    default:
      return '/auth/choose-role';
  }
}

type RefreshedTokens = { access_token: string; refresh_token: string };

function setAuthCookies(response: NextResponse, tokens: RefreshedTokens) {
  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: 7 * 24 * 60 * 60,
    path: '/',
  };
  response.cookies.set('sb-access-token', tokens.access_token, cookieOpts);
  response.cookies.set('refresh_token', tokens.refresh_token, cookieOpts);
}

function clearAuthCookies(response: NextResponse) {
  response.cookies.delete('sb-access-token');
  response.cookies.delete('refresh_token');
  response.cookies.delete('access_token');
}

function applyNoStoreHeaders(response: NextResponse) {
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  return response;
}

async function extractAccessToken(
  req: NextRequest
): Promise<{ token: string | null; refreshed: RefreshedTokens | null }> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader) {
    const t = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (t) return { token: t, refreshed: null };
  }
  const directCookie =
    req.cookies.get('sb-access-token')?.value ||
    req.cookies.get('access_token')?.value;
  if (directCookie) return { token: directCookie, refreshed: null };

  const allCookies = req.cookies.getAll();
  const sbCookie = allCookies.find(
    (c) => c.name.startsWith('sb-') && (c.name.includes('auth-token') || c.name.includes('access-token'))
  );
  if (sbCookie) {
    try {
      const parsed = JSON.parse(decodeURIComponent(sbCookie.value));
      const tokenVal = parsed?.access_token || (Array.isArray(parsed) ? parsed[0] : null);
      if (tokenVal) return { token: String(tokenVal), refreshed: null };
    } catch {
      return { token: sbCookie.value, refreshed: null };
    }
  }

  const refreshTokenCookie = req.cookies.get('refresh_token')?.value;
  if (refreshTokenCookie && supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data: refData } = await supabase.auth.refreshSession({ refresh_token: refreshTokenCookie });
      if (refData?.session?.access_token && refData?.session?.refresh_token) {
        return {
          token: refData.session.access_token,
          refreshed: {
            access_token: refData.session.access_token,
            refresh_token: refData.session.refresh_token,
          },
        };
      }
    } catch {}
  }
  return { token: null, refreshed: null };
}

async function resolveServerUserRole(
  user: { id: string; email?: string; user_metadata?: any },
  token: string
): Promise<{ role: NormalizedRole; orgId: string | null; investorId: string | null }> {
  const emailLower = (user.email || '').toLowerCase().trim();
  if (emailLower === 'shadmannc0516@gmail.com') {
    return { role: 'super-admin', orgId: null, investorId: null };
  }

  let profileRole: string | null = null;
  let orgId: string | null = null;
  let investorId: string | null = null;

  if (supabaseUrl && (supabaseServiceKey || supabaseKey)) {
    const dbClient = createClient(
      supabaseUrl,
      supabaseServiceKey || supabaseKey,
      supabaseServiceKey
        ? { auth: { persistSession: false, autoRefreshToken: false } }
        : { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } }
    );
    const { data: byId } = await dbClient
      .from('users')
      .select('role, organization_id')
      .eq('id', user.id)
      .maybeSingle();
    if (byId) {
      profileRole = byId.role || null;
      orgId = byId.organization_id || null;
    } else if (emailLower) {
      const { data: byEmail } = await dbClient
        .from('users')
        .select('role, organization_id')
        .ilike('email', emailLower)
        .maybeSingle();
      if (byEmail) {
        profileRole = byEmail.role || null;
        orgId = byEmail.organization_id || null;
      }
    }

    const resolvedPre = normalizeRole(profileRole) || normalizeRole(user.user_metadata?.role);
    // An active organization owned by this auth user always takes precedence over a stale startup/founder role
    if (resolvedPre !== 'super-admin' && resolvedPre !== 'incubator') {
      const { data: ownedOrg } = await dbClient
        .from('organizations')
        .select('id')
        .eq('auth_user_id', user.id)
        .limit(1)
        .maybeSingle();
      if (ownedOrg?.id) {
        return { role: 'incubator', orgId: ownedOrg.id, investorId: null };
      }
    }
    if (resolvedPre === 'investor') {
      const { data: invRow } = await dbClient
        .from('investor_profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (invRow?.id) investorId = invRow.id;
    }
    return { role: resolvedPre, orgId, investorId };
  }

  const resolved = normalizeRole(profileRole) || normalizeRole(user.user_metadata?.role);
  return { role: resolved, orgId, investorId };
}

async function verifyOrRefreshUser(
  req: NextRequest,
  token: string | null,
  alreadyRefreshed: RefreshedTokens | null
): Promise<{
  user: { id: string; email?: string; user_metadata?: any } | null;
  token: string | null;
  refreshed: RefreshedTokens | null;
}> {
  if (!supabaseUrl || !supabaseKey) {
    return { user: null, token: null, refreshed: null };
  }
  const supabase = createClient(supabaseUrl, supabaseKey);

  if (token) {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);
    if (!error && user) {
      return { user, token, refreshed: alreadyRefreshed };
    }
  }

  // Access token missing or expired — try refreshing via the httpOnly refresh_token cookie
  // before bouncing an active user to /login or returning 401.
  const refreshTokenCookie = req.cookies.get('refresh_token')?.value;
  if (refreshTokenCookie && !alreadyRefreshed) {
    try {
      const { data: refData } = await supabase.auth.refreshSession({ refresh_token: refreshTokenCookie });
      if (refData?.session?.access_token && refData?.session?.refresh_token && refData.user) {
        return {
          user: refData.user,
          token: refData.session.access_token,
          refreshed: {
            access_token: refData.session.access_token,
            refresh_token: refData.session.refresh_token,
          },
        };
      }
    } catch {}
  }

  return { user: null, token: null, refreshed: null };
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const res = NextResponse.next();

  // ---------------------------------------------------------------------------
  // 0. LEGACY ROUTE REDIRECTION (/dashboard/* -> /incubator/*)
  // ---------------------------------------------------------------------------
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const newPath = pathname.replace(/^\/dashboard/, '/incubator');
    const redirectUrl = new URL(newPath, req.url);
    redirectUrl.search = req.nextUrl.search;
    return NextResponse.redirect(redirectUrl);
  }

  // ---------------------------------------------------------------------------
  // 1. AUTH GUEST PAGES (/login, /signup, /forgot-password) -> Redirect logged-in users
  // ---------------------------------------------------------------------------
  const isAuthGuestPage =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/auth/forgot-password' ||
    pathname === '/super-admin/login';

  if (isAuthGuestPage) {
    const { token: initialToken, refreshed: initialRefreshed } = await extractAccessToken(req);
    const { user, token, refreshed } = await verifyOrRefreshUser(req, initialToken, initialRefreshed);
    if (user && token) {
      const { role: normRole, orgId, investorId } = await resolveServerUserRole(user, token);
      const redirectRes = applyNoStoreHeaders(
        NextResponse.redirect(new URL(dashboardForRole(normRole, orgId, investorId), req.url))
      );
      if (refreshed) setAuthCookies(redirectRes, refreshed);
      return redirectRes;
    }
    if (initialToken) {
      const cleared = NextResponse.next();
      clearAuthCookies(cleared);
      return cleared;
    }
    return res;
  }

  // ---------------------------------------------------------------------------
  // 2. PAGE ROUTE PROTECTION (Verify session & enforce server-side role guard)
  // ---------------------------------------------------------------------------
  const isSuperAdminPage = pathname.startsWith('/super-admin') && !pathname.startsWith('/super-admin/login');
  const isIncubatorPage = pathname === '/incubator' || pathname.startsWith('/incubator/');
  const isMentorPage = pathname === '/mentor' || pathname.startsWith('/mentor/');
  const isInvestorPage = pathname === '/investor' || pathname.startsWith('/investor/');
  const isExploreProgramsPage =
    pathname === '/startup/application' || pathname.startsWith('/startup/application/');
  const isStartupPage =
    (pathname === '/startup' || pathname.startsWith('/startup/')) &&
    !isExploreProgramsPage;
  const isProtectedUserPage =
    isIncubatorPage ||
    isMentorPage ||
    isStartupPage ||
    isExploreProgramsPage ||
    isInvestorPage ||
    pathname.includes('/status') ||
    pathname === '/choose-role';

  if (isSuperAdminPage || isProtectedUserPage) {
    const { token: initialToken, refreshed: initialRefreshed } = await extractAccessToken(req);
    const redirectToLogin = () => {
      const redirectPath = isSuperAdminPage ? '/super-admin/login' : '/login';
      const loginUrl = new URL(redirectPath, req.url);
      loginUrl.searchParams.set('next', pathname + req.nextUrl.search);
      const r = NextResponse.redirect(loginUrl);
      clearAuthCookies(r);
      return applyNoStoreHeaders(r);
    };

    const { user, token, refreshed } = await verifyOrRefreshUser(req, initialToken, initialRefreshed);

    if (!user || !token) {
      return redirectToLogin();
    }

    const { role: normRole, orgId, investorId } = await resolveServerUserRole(user, token);

    const roleRedirect = (dest: string) => {
      const r = applyNoStoreHeaders(NextResponse.redirect(new URL(dest, req.url)));
      if (refreshed) setAuthCookies(r, refreshed);
      return r;
    };

    if (isSuperAdminPage && normRole !== 'super-admin') {
      return roleRedirect(dashboardForRole(normRole, orgId, investorId));
    }
    if (isIncubatorPage && normRole !== 'incubator') {
      return roleRedirect(dashboardForRole(normRole, orgId, investorId));
    }
    if (isMentorPage && normRole !== 'mentor') {
      return roleRedirect(dashboardForRole(normRole, orgId, investorId));
    }
    if (isStartupPage && normRole !== 'startup') {
      return roleRedirect(dashboardForRole(normRole, orgId, investorId));
    }
    if (isInvestorPage) {
      if (normRole !== 'investor') {
        return roleRedirect(dashboardForRole(normRole, orgId, investorId));
      }
      const seg = pathname.split('/')[2];
      if (seg && seg !== 'onboarding' && investorId && seg !== investorId) {
        return roleRedirect(`/investor/${investorId}/dashboard`);
      }
    }

    if (refreshed) setAuthCookies(res, refreshed);
    return applyNoStoreHeaders(res);
  }

  // ---------------------------------------------------------------------------
  // 2. API ROUTE PROTECTION
  // ---------------------------------------------------------------------------
  // Item 5: Only public initial application submission and status lookup are exempt
  const isPublicApplicationAction =
    (req.method === 'POST' && pathname === '/api/v1/applications') ||
    pathname.startsWith('/api/v1/applications/status');

  const isProtectedApiRoute =
    pathname.startsWith('/api/v1/') &&
    !pathname.includes('/auth/login') &&
    !pathname.includes('/auth/signup') &&
    !pathname.includes('/auth/me') &&
    !pathname.includes('/auth/bootstrap') &&
    !pathname.includes('/auth/refresh-token') &&
    !pathname.includes('/auth/forgot-password') &&
    !pathname.includes('/auth/reset-password') &&
    !pathname.includes('/auth/verify-email') &&
    !pathname.includes('/auth/google-callback') &&
    !pathname.includes('/reports/dashboard') &&
    !(req.method === 'GET' && pathname === '/api/v1/incubators') &&
    !isPublicApplicationAction;

  if (isProtectedApiRoute) {
    let authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
    let refreshedApiTokens: RefreshedTokens | null = null;

    // If Authorization header is absent, check Supabase auth token cookie or refresh token
    if (!authHeader) {
      const directCookie =
        req.cookies.get('sb-access-token')?.value ||
        req.cookies.get('access_token')?.value;
      if (directCookie) {
        authHeader = `Bearer ${directCookie}`;
      } else {
        const allCookies = req.cookies.getAll();
        const sbCookie = allCookies.find(
          (c) => c.name.startsWith('sb-') && (c.name.includes('auth-token') || c.name.includes('access-token'))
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

      // Check if refresh_token exists as fallback
      if (!authHeader) {
        const refreshTokenCookie = req.cookies.get('refresh_token')?.value;
        if (refreshTokenCookie) {
          try {
            const supabase = createClient(supabaseUrl, supabaseKey);
            const { data: refData } = await supabase.auth.refreshSession({ refresh_token: refreshTokenCookie });
            if (refData?.session?.access_token) {
              authHeader = `Bearer ${refData.session.access_token}`;
              if (refData.session.refresh_token) {
                refreshedApiTokens = {
                  access_token: refData.session.access_token,
                  refresh_token: refData.session.refresh_token,
                };
              }
            }
          } catch {}
        }
      }
    }

    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized: Missing Authorization header' }, { status: 401 });
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized: Missing token' }, { status: 401 });
    }

    // Item 4: Support dev/test mock tokens strictly on localhost
    const host = req.headers.get('host') || '';
    const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1');
    const cleanToken = token.replace(/^(Bearer\s*)+/i, '').trim().toLowerCase();
    if (
      process.env.NODE_ENV !== 'production' &&
      isLocalhost &&
      (cleanToken.includes('mock') || cleanToken.includes('admin') || cleanToken.includes('founder'))
    ) {
      return res;
    }

    // Verify token signature with Supabase (falling back to refresh_token cookie if expired)
    const { user, token: activeToken, refreshed: apiRefreshed } = await verifyOrRefreshUser(
      req,
      token,
      refreshedApiTokens ? refreshedApiTokens : null
    );

    if (!user || !activeToken) {
      return NextResponse.json({ error: 'Session expired or invalid' }, { status: 401 });
    }
    refreshedApiTokens = apiRefreshed;
    authHeader = `Bearer ${activeToken}`;

    // Role check logic for Super Admin, Incubator, Mentor & Investor API routes
    if (pathname.startsWith('/api/v1/super-admin')) {
      const { role: normRole } = await resolveServerUserRole(user, activeToken);
      if (normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Super Admin access required' }, { status: 403 });
      }
    } else if (pathname.startsWith('/api/v1/incubator')) {
      const { role: normRole } = await resolveServerUserRole(user, activeToken);
      if (normRole !== 'incubator' && normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Incubator access required' }, { status: 403 });
      }
    } else if (pathname.startsWith('/api/v1/mentor/') || pathname === '/api/v1/mentor') {
      const { role: normRole } = await resolveServerUserRole(user, activeToken);
      if (normRole !== 'mentor' && normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Mentor access required' }, { status: 403 });
      }
    } else if (pathname.startsWith('/api/v1/investor/') || pathname === '/api/v1/investor') {
      const { role: normRole } = await resolveServerUserRole(user, activeToken);
      if (normRole !== 'investor' && normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Investor access required' }, { status: 403 });
      }
    }
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('authorization', authHeader);
    const apiNextRes = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    if (refreshedApiTokens) setAuthCookies(apiNextRes, refreshedApiTokens);
    return apiNextRes;
  }

  return res;
}

export const config = {
  matcher: [
    '/login',
    '/signup',
    '/forgot-password',
    '/auth/forgot-password',
    '/super-admin/login',
    '/api/v1/:path*',
    '/incubator',
    '/incubator/:path*',
    '/dashboard',
    '/dashboard/:path*',
    '/startup',
    '/startup/:path*',
    '/mentor',
    '/mentor/:path*',
    '/investor',
    '/investor/:path*',
    '/super-admin',
    '/super-admin/:path*',
    '/choose-role',
    '/programs/preincubator/status',
    '/programs/preincubator/status/:path*',
    '/programs/:path*/status',
    '/programs/:path*/status/:subpath*',
  ],
};
