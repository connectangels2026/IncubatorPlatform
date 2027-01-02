'use client';

import React, { useEffect, ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/frontend/context/AuthContext';
import { supabase } from '@/backend/lib/supabase';
import { Sidebar } from '@/frontend/components/layouts/Sidebar';
import { IncubatorTopBar } from '@/frontend/components/incubator/IncubatorTopBar';
import { readBasicUserOrgCache, writeBasicUserOrgCache } from '@/frontend/lib/incubatorCache';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: string;
}

export default function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, session, organization, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isIncubatorPath = Boolean(pathname?.startsWith('/incubator'));
  const [cachedOrgName, setCachedOrgName] = React.useState('My Incubator');

  useEffect(() => {
    if (organization?.name || user?.email) {
      if (organization?.name) setCachedOrgName(organization.name);
      writeBasicUserOrgCache({
        userId: user?.id,
        orgId: organization?.id || (user as any)?.organization_id,
        orgName: organization?.name,
        userEmail: user?.email,
      });
    } else {
      const cached = readBasicUserOrgCache();
      if (cached?.orgName) setCachedOrgName(cached.orgName);
    }
  }, [organization?.id, organization?.name, user?.id, user?.email]);
  const [isCheckingApplication, setIsCheckingApplication] = React.useState(true);
  const [mustChangePassword, setMustChangePassword] = React.useState(false);
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [pwSaving, setPwSaving] = React.useState(false);

  useEffect(() => {
    let active = true;
    async function checkMustChangePassword() {
      if (!user || !session || isLoading) return;
      const u = user as any;
      if (u.first_login_done === false) {
        router.replace('/auth/reset-password?forced=1');
        return;
      }
      if (u.must_change_password === true) {
        setMustChangePassword(true);
        return;
      }
      // Skip redundant /api/v1/auth/me call when password flags are already loaded in AuthContext
      if (typeof u.first_login_done === 'boolean' && typeof u.must_change_password === 'boolean') {
        return;
      }
      // Incubator staff who just logged in have first_login_done resolved server-side
      const cachedRole = typeof window !== 'undefined' ? localStorage.getItem('user_role') : null;
      const roleLower = String(u.role || u.user_metadata?.role || cachedRole || '').toLowerCase();
      if (
        typeof u.first_login_done === 'boolean' &&
        (roleLower === 'admin' || roleLower === 'incubator_admin' || roleLower === 'incubator' || roleLower === 'super-admin' || roleLower === 'super_admin')
      ) {
        return;
      }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('auth:unauthorized'));
            router.replace(`/login?expired=true&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          }
          return;
        }
        if (res.ok) {
          const d = await res.json();
          if (active && d?.user?.first_login_done === false) {
            router.replace('/auth/reset-password?forced=1');
            return;
          }
          if (active && d?.user?.must_change_password === true) {
            setMustChangePassword(true);
          }
        }
      } catch {
        // ignore
      }
    }
    checkMustChangePassword();
    return () => {
      active = false;
    };
  }, [user, isLoading, router]);

  const handleForcedPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/v1/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to update password');
      }
      setMustChangePassword(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPwError(err?.message || 'Failed to update password');
    } finally {
      setPwSaving(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function checkAccess() {
      if (isLoading) return;
      if (!user || !session) {
        const nextUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '';
        router.replace(nextUrl ? `/login?next=${encodeURIComponent(nextUrl)}` : '/login');
        return;
      }

      if (user) {
        const emailLower = (user.email || '').toLowerCase();
        const role = (user as any)?.role || (user as any)?.user_metadata?.role || null;

        // Admins, super-admins, and incubator staff bypass review gating
        if (
          emailLower === 'arba1@gmail.com' ||
          emailLower === 'admin@nuturecave.com' ||
          role === 'admin' ||
          role === 'super-admin' ||
          role === 'super_admin' ||
          role === 'incubator_admin' ||
          role === 'incubator' ||
          Boolean(organization?.id || (user as any)?.organization_id)
        ) {
          if (isMounted) setIsCheckingApplication(false);
          return;
        }

        // Check if user has an application pending review or missing organization
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token ? `Bearer ${session.access_token}` : '';
          const authHeaders: Record<string, string> = token ? { Authorization: token } : {};

          const res = await fetch(`/api/v1/applications/status?email=${encodeURIComponent(emailLower)}`, {
            headers: authHeaders,
          });
          const data = await res.json();
          const appsList: any[] = data?.applications || (data?.data ? [data.data] : []);

          // 1. Check if user has at least one accepted or admitted application
          const hasAcceptedApp = appsList.some((a: any) => {
            const s = (a?.status || '').toLowerCase();
            return s === 'accepted' || s === 'admitted';
          });

          if (hasAcceptedApp) {
            // Admitted startup founder: grant access directly
            if (isMounted) setIsCheckingApplication(false);
            return;
          }

          // 2. If no accepted application but has pending/rejected applications -> route to status page
          if (appsList.length > 0) {
            const targetApp = appsList[0];
            router.push(`/programs/preincubator/status?id=${targetApp.id}`);
            return;
          }

          // 3. Check if user has an organization_id assigned (incubators / staff)
          const meRes = await fetch('/api/v1/auth/me', { headers: authHeaders, cache: 'no-store' });
          if (meRes.status === 401) {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('auth:unauthorized'));
              router.replace(`/login?expired=true&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
            }
            return;
          }
          let hasOrg = false;
          if (meRes.ok) {
            const meData = await meRes.json();
            hasOrg = !!meData?.organization?.id;
          }

          // If no approved organization and no applications, route to appropriate onboarding
          if (!hasOrg) {
            if (!role) {
              router.push('/auth/choose-role');
              return;
            }
            if (role === 'startup' || role === 'founder') {
              if (
                typeof window !== 'undefined' &&
                (window.location.pathname.startsWith('/programs') ||
                  window.location.pathname.startsWith('/startup/') ||
                  window.location.pathname === '/choose-startup')
              ) {
                if (isMounted) setIsCheckingApplication(false);
                return;
              }
              if (typeof window !== 'undefined' && window.location.pathname !== '/startup/application') {
                router.replace('/startup/application');
              } else if (isMounted) {
                setIsCheckingApplication(false);
              }
              return;
            }
            if (role === 'mentor') {
              if (typeof window !== 'undefined' && window.location.pathname.startsWith('/mentor/')) {
                if (isMounted) setIsCheckingApplication(false);
                return;
              }
              router.push('/mentor/dashboard');
              return;
            }
            if (role === 'pending_incubator') {
              router.push('/auth/incubator-plans');
              return;
            }
            if (role === 'incubator_admin') {
              router.push('/auth/signup-incubator');
              return;
            }
            // Default fallback
            router.push('/auth/choose-role');
            return;
          }
        } catch (e) {
          console.warn('ProtectedRoute access check:', e);
        }

        if (isMounted) setIsCheckingApplication(false);
      }
    }

    checkAccess();

    return () => {
      isMounted = false;
    };
  }, [user, session, isLoading, router]);

  if (isLoading || (user && session && isCheckingApplication)) {
    if (isIncubatorPath) {
      return (
        <div className="h-screen flex bg-slate-50 text-slate-800 antialiased overflow-hidden font-sans">
          <Sidebar mobileOpen={false} onCloseMobile={() => {}} onLogout={() => router.push('/login')} />
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            <IncubatorTopBar
              breadcrumbs={[]}
              onOpenMobileSidebar={() => {}}
              orgNameOverride={organization?.name || cachedOrgName}
            />
            <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
              <div className="space-y-2 animate-pulse">
                <div className="h-7 w-48 bg-slate-200 rounded-lg" />
                <div className="h-4 w-80 bg-slate-100 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-36 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="h-5 w-24 bg-slate-100 rounded" />
                    <div className="h-4 w-40 bg-slate-200 rounded" />
                    <div className="h-3 w-32 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
            </main>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Checking cohort admission status...</p>
        </div>
      </div>
    );
  }

  if (!user || !session) {
    return null;
  }

  if (requiredRole) {
    const userRole = (user.user_metadata?.role as string) || 'user';
    if (userRole !== requiredRole) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-sm text-center">
            <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
            <p className="text-xs text-slate-500 mt-1">You do not have the required permissions to view this page.</p>
          </div>
        </div>
      );
    }
  }

  return (
    <>
      {children}
      {mustChangePassword && (
        <div className="fixed inset-0 z-[200] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleForcedPasswordUpdate}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">Change Your Password</h2>
              <p className="text-slate-500 mt-1">
                For security, please set a new password before continuing.
              </p>
            </div>
            {pwError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {pwError}
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Confirm Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold cursor-pointer"
            >
              {pwSaving ? 'Updating...' : 'Update Password & Continue'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
