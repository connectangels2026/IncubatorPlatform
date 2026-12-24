'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Star,
  Check,
} from 'lucide-react';
import { useAuth } from '@/frontend/context/AuthContext';
import { signInWithGoogle } from '@/backend/services/auth';
import { supabase } from '@/backend/lib/supabase';
import Logo from '@/frontend/components/ui/Logo';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams
    ? searchParams.get('next') || searchParams.get('redirect') || searchParams.get('returnUrl')
    : null;
  // Sanitize redirect URL to prevent loops back to login/auth pages
  const isInvalidRedirect = !rawRedirect || rawRedirect.includes('/login') || rawRedirect.includes('/auth/login');
  const redirectTo = isInvalidRedirect ? null : rawRedirect;
  const { login, user, isLoading: authLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const urlError = searchParams ? searchParams.get('error') : null;
  const [error, setError] = useState<string | null>(urlError);

  useEffect(() => {
    if (urlError) setError(urlError);
  }, [urlError]);
  const redirectingToRole = useRef(false);

  const routeUserAfterAuth = async (userEmail?: string, orgId?: string, roleOverride?: string) => {
    if (redirectingToRole.current) return;

    const cachedOrgId = typeof window !== 'undefined' ? localStorage.getItem('org_id') : null;

    let role = (roleOverride || (user as any)?.role || (user as any)?.user_metadata?.role || '').toLowerCase();
    const emailToCheck = (userEmail || user?.email || '').trim().toLowerCase();
    let effectiveOrgId = orgId || cachedOrgId;

    const fetchMeWithAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
        const res = await fetch('/api/v1/auth/me', { headers });
        if (res.ok) {
          return await res.json();
        }
      } catch (err) {
        console.warn('Error fetching auth me:', err);
      }
      return null;
    };

    // Always resolve authoritative role & first_login_done via /api/v1/auth/me
    const meData = emailToCheck && emailToCheck !== 'shadmannc0516@gmail.com' ? await fetchMeWithAuth() : null;
    if (meData?.user?.first_login_done === false) {
      router.push('/auth/reset-password?forced=1');
      return;
    }

    if (!role && emailToCheck && emailToCheck !== 'shadmannc0516@gmail.com') {
      if (meData?.user?.role) {
        role = meData.user.role.toLowerCase();
        if (typeof window !== 'undefined') localStorage.setItem('user_role', role);
      }
      if (meData?.organization?.id) {
        effectiveOrgId = meData.organization.id;
        if (typeof window !== 'undefined' && effectiveOrgId) localStorage.setItem('org_id', effectiveOrgId);
      }

      if (!role) {
        router.push('/auth/choose-role');
        return;
      }
    }

    if (redirectTo && redirectTo.startsWith('/')) {
      const allowRedirect =
        role === 'super-admin' ||
        role === 'super_admin' ||
        (role === 'mentor' && redirectTo.startsWith('/mentor')) ||
        (role === 'investor' && redirectTo.startsWith('/investor')) ||
        ((role === 'startup' || role === 'founder') && (redirectTo.startsWith('/startup') || redirectTo.startsWith('/programs'))) ||
        (['admin', 'incubator_admin', 'incubator'].includes(role) && redirectTo.startsWith('/incubator'));
      if (allowRedirect) {
        router.push(redirectTo);
        return;
      }
    }

    if (emailToCheck) {
      // 1. Super Admin account routing
      if (
        emailToCheck === 'shadmannc0516@gmail.com' ||
        role === 'super-admin' ||
        role === 'super_admin'
      ) {
        router.push('/super-admin/dashboard');
        return;
      }

      // 2. Incubator admin routing (connect to incubator dashboard, separate from super-admin)
      const isIncubatorRole =
        role === 'admin' ||
        role === 'incubator_admin' ||
        role === 'incubator';

      let effectiveOrgId = orgId || (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null);

      if (isIncubatorRole) {
        if (!effectiveOrgId) {
          const meData = await fetchMeWithAuth();
          if (meData?.organization?.id) {
            effectiveOrgId = meData.organization.id;
            if (typeof window !== 'undefined' && effectiveOrgId) localStorage.setItem('org_id', effectiveOrgId);
          }
        }
        router.push(effectiveOrgId ? `/incubator?org=${effectiveOrgId}` : '/incubator');
        return;
      }

      if (role === 'mentor') {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const mRes = await fetch('/api/v1/mentors/apply', {
            headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          });
          if (mRes.ok) {
            const mData = await mRes.json();
            router.push(mData?.existingApplication ? '/mentor/dashboard' : '/mentor/application-form');
            return;
          }
        } catch {
          // fallback below
        }
        router.push('/mentor/dashboard');
        return;
      }

      // 3. Check if user owns an incubator organization in database
      try {
        const meRes = await fetch('/api/v1/auth/me');
        const meData = await meRes.json();
        if (meData?.organization?.id) {
          if (typeof window !== 'undefined') localStorage.setItem('org_id', meData.organization.id);
          router.push(`/incubator?org=${meData.organization.id}`);
          return;
        }
      } catch (e) {
        // Fallback to startup application checks
      }

      // 4. Startup routing: check if user has an active startup record
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
        const res = await fetch('/api/v1/startups/me', { headers });
        const data = await res.json();

        if (res.ok && data?.has_assigned_dashboard && data?.startup?.id) {
          // If founder has multiple startups, send to choose-startup
          try {
            const fsRes = await fetch('/api/founder/startups', { headers });
            if (fsRes.ok) {
              const fsData = await fsRes.json();
              if ((fsData?.startups?.length || 0) >= 2 || (fsData?.total || 0) >= 2) {
                router.push('/choose-startup');
                return;
              }
            }
          } catch {}

          if (typeof window !== 'undefined' && data.startup.organization_id) {
            localStorage.setItem('org_id', data.startup.organization_id);
          }

          // Check if startup track (software, hardware, or both) has been selected
          const existingTrack =
            data.startup.track ||
            data.application?.form_data?.startup_track ||
            (session?.user as any)?.user_metadata?.startup_track ||
            (typeof window !== 'undefined' ? localStorage.getItem('startup_track') : null);

          if (!existingTrack) {
            router.push('/choose-role');
            return;
          }

          router.push('/startup/dashboard');
          return;
        }

        // If no active startup record, redirect strictly to the Review page
        router.push('/programs/preincubator/status');
        return;
      } catch (e) {
        console.warn('Startup check error on login:', e);
        router.push('/programs/preincubator/status');
        return;
      }
    }

    // Default fallback
    router.push('/programs/preincubator/status');
  };

  // Redirect if already logged in
  useEffect(() => {
    if (user && !isLoading && !authLoading && !redirectingToRole.current) {
      routeUserAfterAuth(user.email, undefined, (user as any)?.role);
    }
  }, [user, isLoading, authLoading, router, redirectTo]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    const res = await login(email, password);

    if (res.success) {
      redirectingToRole.current = true;
      if ((res.user as any)?.first_login_done === false || res.redirect_to?.startsWith('/auth/reset-password')) {
        window.location.assign('/auth/reset-password?forced=1');
        return;
      }
      const userRole = (res.user?.role || '').toLowerCase();
      const isStaffOrAdmin =
        userRole === 'admin' ||
        userRole === 'incubator' ||
        userRole === 'incubator_admin' ||
        userRole === 'super-admin' ||
        userRole === 'super_admin' ||
        userRole === 'organization';

      let targetDestination = res.redirect_to || '/programs/preincubator/status';
      if (redirectTo && redirectTo.startsWith('/')) {
        const isAllowedForRole =
          userRole === 'super-admin' ||
          userRole === 'super_admin' ||
          (isStaffOrAdmin && redirectTo.startsWith('/incubator')) ||
          (userRole === 'mentor' && redirectTo.startsWith('/mentor')) ||
          (userRole === 'investor' && redirectTo.startsWith('/investor')) ||
          ((userRole === 'startup' || userRole === 'founder') &&
            (redirectTo.startsWith('/startup') || redirectTo.startsWith('/programs') || redirectTo.startsWith('/choose-startup')));
        if (isAllowedForRole) {
          targetDestination = redirectTo;
        }
      }
      window.location.assign(targetDestination);
      return;
    } else if (res.code === 'ROLE_NOT_SELECTED') {
      redirectingToRole.current = true;
      setIsLoading(false);
      window.location.replace(res.next_step || '/auth/choose-role');
      return;
    } else if (res.error?.includes('verify')) {
      setError(res.error || 'Please verify your email before logging in');
    } else {
      setError(res.error || 'Invalid credentials');
    }
    setIsLoading(false);
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err.message || 'Google sign in failed');
    }
  };

  const avatars = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=100&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&auto=format&fit=crop&q=80',
  ];

  return (
    <div className="relative min-h-screen bg-[#f8fafc] flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-hidden select-none">
      {/* Ambient background glow spots & dot grid matching mockup */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/4 -left-24 w-[420px] h-[420px] rounded-full bg-cyan-400/35 blur-[120px]" />
        <div className="absolute top-10 -right-24 w-[440px] h-[440px] rounded-full bg-blue-500/25 blur-[130px]" />
        <div className="absolute -bottom-24 -left-20 w-[420px] h-[420px] rounded-full bg-blue-400/30 blur-[120px]" />
        <div className="absolute -bottom-24 -right-24 w-[460px] h-[460px] rounded-full bg-cyan-300/35 blur-[130px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.35)_1.2px,transparent_0)] [background-size:24px_24px]" />
      </div>

      {/* Top Right Floating Action */}
      <div className="relative z-10 w-full max-w-6xl mx-auto flex justify-end">
        <Link
          href="/signup"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-xs hover:border-slate-300 text-xs font-semibold text-slate-700 hover:text-blue-600 transition"
        >
          <span>New to Arba360? Apply / Register</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Main Content: Left Hero + Right Card */}
      <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center my-auto py-4">
        {/* Left Side: Brand Showcase matching image */}
        <div className="lg:col-span-6 xl:col-span-7 space-y-7">
          {/* Logo */}
          <Logo size="lg" href="/" />

          {/* Headline - Exact 3-line quote formatting */}
          <h1 className="text-[34px] sm:text-[40px] lg:text-[44px] font-extrabold tracking-tight text-slate-900 leading-[1.18]">
            &lsquo;Accelerate Your<br />
            Startup Journey with<br />
            <span className="text-[#2563eb]">Arba360</span>&rsquo;
          </h1>

          {/* Feature Bullets with matching circular checkmark */}
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-3 text-slate-800 font-medium text-sm sm:text-[15px]">
              <div className="w-5 h-5 rounded-full border-[1.5px] border-[#2563eb] flex items-center justify-center text-[#2563eb] shrink-0">
                <svg className="w-3 h-3 stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <span>Seed Funding Support</span>
            </div>

            <div className="flex items-center gap-3 text-slate-800 font-medium text-sm sm:text-[15px]">
              <div className="w-5 h-5 rounded-full border-[1.5px] border-[#2563eb] flex items-center justify-center text-[#2563eb] shrink-0">
                <svg className="w-3 h-3 stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <span>1-on-1 Dedicated Mentorship</span>
            </div>

            <div className="flex items-center gap-3 text-slate-800 font-medium text-sm sm:text-[15px]">
              <div className="w-5 h-5 rounded-full border-[1.5px] border-[#2563eb] flex items-center justify-center text-[#2563eb] shrink-0">
                <svg className="w-3 h-3 stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <span>Demo Day Investor Access</span>
            </div>
          </div>

          {/* Social Proof */}
          <div className="flex items-center gap-4 pt-3">
            <div className="grid grid-cols-3 gap-1.5 w-24">
              {avatars.map((url, i) => (
                <div key={i} className="w-7 h-7 rounded-full overflow-hidden border border-white shadow-2xs">
                  <img src={url} alt="Founder" className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 leading-snug">
                Joined by <span className="text-slate-900 font-extrabold">500+ funded</span><br />
                startups and 12 cohorts
              </p>
              <div className="flex items-center gap-1 mt-1 text-amber-400">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Login Card matching image */}
        <div className="lg:col-span-6 xl:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_15px_35px_-5px_rgba(37,99,235,0.08),0_5px_15px_rgba(0,0,0,0.03)] p-8 sm:p-9 transition-all">
            <div className="text-center mb-6">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Welcome Back, Founder</h2>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Sign in to access your startup dashboard, mentors,<br className="hidden sm:block" /> and program resources.
              </p>
            </div>

            {/* Social Logins */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="flex items-center justify-center gap-2 h-11 px-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition text-xs font-semibold text-slate-700"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                className="flex items-center justify-center gap-2 h-11 px-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition text-xs font-semibold text-slate-700"
              >
                <svg className="w-4 h-4 fill-slate-800" viewBox="0 0 24 24">
                  <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                <span>Continue with GitHub</span>
              </button>
            </div>

            {/* Divider */}
            <div className="relative flex items-center justify-center mb-5">
              <div className="w-full border-t border-slate-200" />
              <span className="absolute px-3 bg-white text-[11px] text-slate-400">
                Or continue with work email
              </span>
            </div>

            {searchParams?.get('expired') === 'true' && !error && (
              <div className="mb-4 p-2.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl font-medium">
                Your session has expired. Please sign in again to continue.
              </div>
            )}

            {error && (
              <div className="mb-4 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Email with icon on LEFT matching image */}
              <div>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter Your Email"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition"
                  />
                </div>
              </div>

              {/* Password with eye & lock on RIGHT matching image */}
              <div>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full h-11 px-3.5 pr-14 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition"
                  />
                  <div className="absolute right-3 flex items-center gap-1.5 text-slate-400">
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-1 hover:text-slate-600 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <Lock className="w-4 h-4 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Keep me logged in & Forgot password */}
              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer text-slate-600 select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-cyan-500"
                  />
                  <span>Keep me logged in</span>
                </label>
                <Link href="/forgot-password" className="font-medium text-blue-600 hover:text-blue-700 transition">
                  Forgot password?
                </Link>
              </div>

              {/* Submit CTA Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-[#0066ff] to-[#00d4ff] hover:from-blue-700 hover:to-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-[0_8px_25px_rgba(0,180,255,0.35)] transition-all cursor-pointer disabled:opacity-75"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Sign In to Dashboard</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-sm font-semibold text-slate-500">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
