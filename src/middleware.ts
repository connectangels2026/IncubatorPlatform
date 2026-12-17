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
  if (['admin', 'incubator_admin', 'incubator', 'organization', 'staff'].includes(r)) return 'incubator';
  if (r === 'mentor') return 'mentor';
  if (r === 'startup' || r === 'founder') return 'startup';
  if (r === 'investor') return 'investor';
  return null;
}

function dashboardForRole(role: NormalizedRole, orgId?: string | null): string {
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
      return '/investor/onboarding';
    default:
      return '/auth/choose-role';
  }
}

async function extractAccessToken(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader) {
    const t = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (t) return t;
  }
  const directCookie =
    req.cookies.get('sb-access-token')?.value ||
    req.cookies.get('access_token')?.value;
  if (directCookie) return directCookie;

  const allCookies = req.cookies.getAll();
  const sbCookie = allCookies.find(
    (c) => c.name.startsWith('sb-') && (c.name.includes('auth-token') || c.name.includes('access-token'))
  );
  if (sbCookie) {
    try {
      const parsed = JSON.parse(decodeURIComponent(sbCookie.value));
      const tokenVal = parsed?.access_token || (Array.isArray(parsed) ? parsed[0] : null);
      if (tokenVal) return String(tokenVal);
    } catch {
      return sbCookie.value;
    }
  }

  const refreshTokenCookie = req.cookies.get('refresh_token')?.value;
  if (refreshTokenCookie && supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data: refData } = await supabase.auth.refreshSession({ refresh_token: refreshTokenCookie });
      if (refData?.session?.access_token) return refData.session.access_token;
    } catch {}
  }
  return null;
}

async function resolveServerUserRole(
  user: { id: string; email?: string; user_metadata?: any },
  token: string
): Promise<{ role: NormalizedRole; orgId: string | null }> {
  const emailLower = (user.email || '').toLowerCase().trim();
  if (emailLower === 'shadmannc0516@gmail.com') {
    return { role: 'super-admin', orgId: null };
  }

  let profileRole: string | null = null;
  let orgId: string | null = null;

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
  }

  const resolved = normalizeRole(profileRole) || normalizeRole(user.user_metadata?.role);
  return { role: resolved, orgId };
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
  // 1. PAGE ROUTE PROTECTION (Verify session & enforce server-side role guard)
  // ---------------------------------------------------------------------------
  const isSuperAdminPage = pathname.startsWith('/super-admin') && !pathname.startsWith('/super-admin/login');
  const isIncubatorPage = pathname === '/incubator' || pathname.startsWith('/incubator/');
  const isMentorPage = pathname === '/mentor' || pathname.startsWith('/mentor/');
  const isStartupPage =
    (pathname === '/startup' || pathname.startsWith('/startup/')) &&
    !pathname.startsWith('/startup/application');
  const isProtectedUserPage =
    isIncubatorPage ||
    isMentorPage ||
    isStartupPage ||
    pathname.startsWith('/investor') ||
    pathname.includes('/status') ||
    pathname === '/choose-role';

  if (isSuperAdminPage || isProtectedUserPage) {
    const token = await extractAccessToken(req);
    const redirectToLogin = () => {
      const redirectPath = isSuperAdminPage ? '/super-admin/login' : '/login';
      const loginUrl = new URL(redirectPath, req.url);
      loginUrl.searchParams.set('redirect', pathname + req.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    };

    if (!token || !supabaseUrl || !supabaseKey) {
      return redirectToLogin();
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) {
      return redirectToLogin();
    }

    const { role: normRole, orgId } = await resolveServerUserRole(user, token);

    if (isSuperAdminPage && normRole !== 'super-admin') {
      return NextResponse.redirect(new URL(dashboardForRole(normRole, orgId), req.url));
    }
    if (isIncubatorPage && normRole !== 'incubator') {
      return NextResponse.redirect(new URL(dashboardForRole(normRole, orgId), req.url));
    }
    if (isMentorPage && normRole !== 'mentor') {
      return NextResponse.redirect(new URL(dashboardForRole(normRole, orgId), req.url));
    }
    if (isStartupPage && normRole !== 'startup') {
      return NextResponse.redirect(new URL(dashboardForRole(normRole, orgId), req.url));
    }

    return res;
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

    // Verify token signature with Supabase
    const supabase = createClient(supabaseUrl, supabaseKey);
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) {
      return NextResponse.json({ error: 'Session expired or invalid' }, { status: 401 });
    }

    // Role check logic for Super Admin & Incubator API routes
    if (pathname.startsWith('/api/v1/super-admin')) {
      const { role: normRole } = await resolveServerUserRole(user, token);
      if (normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Super Admin access required' }, { status: 403 });
      }
    } else if (pathname.startsWith('/api/v1/incubator')) {
      const { role: normRole } = await resolveServerUserRole(user, token);
      if (normRole !== 'incubator' && normRole !== 'super-admin') {
        return NextResponse.json({ error: 'Forbidden: Incubator access required' }, { status: 403 });
      }
    }
    const requestHeaders = new Headers(req.headers);
    if (authHeader && !requestHeaders.get('authorization')) {
      requestHeaders.set('authorization', authHeader);
    }
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  return res;
}

export const config = {
  matcher: [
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
