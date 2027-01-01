'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/frontend/context/AuthContext';
import { Building2, Rocket, ArrowRight } from 'lucide-react';
import Logo from '@/frontend/components/ui/Logo';

import { useEffect } from 'react';
import { supabase } from '@/backend/lib/supabase';

export default function StartupApplicationPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [sessionUser, setSessionUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const redirectToLogin = (expired = false) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
      router.replace(expired ? '/login?expired=true&next=/startup/application' : '/login?next=/startup/application');
    };

    const verifyAuthAndRole = async () => {
      if (authLoading) return;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user || !session.access_token) {
          redirectToLogin(false);
          return;
        }

        // Verify the active token against the server before trusting any cached role/state
        const meAuthRes = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: 'no-store',
        });
        if (meAuthRes.status === 401) {
          redirectToLogin(true);
          return;
        }

        let role: string | null = null;
        if (meAuthRes.ok) {
          const meAuthData = await meAuthRes.json();
          role = meAuthData?.user?.role || null;
          if (role && typeof window !== 'undefined') {
            localStorage.setItem('user_role', role);
          }
        }

        setSessionUser(session.user);

        if (!role) {
          role = session.user.user_metadata?.role || (user as any)?.role || null;
        }

        if (!role && session?.user?.id) {
          try {
            const cleanEmail = (session.user.email || '').trim().toLowerCase();
            let uRec: any = null;

            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.user.id)) {
              const { data: byId } = await supabase
                .from('users')
                .select('role')
                .eq('id', session.user.id)
                .maybeSingle();
              if (byId) uRec = byId;
            }

            if (!uRec && cleanEmail) {
              const { data: byEmail } = await supabase
                .from('users')
                .select('role')
                .ilike('email', cleanEmail)
                .maybeSingle();
              if (byEmail) uRec = byEmail;
            }

            if (uRec?.role) {
              const resolvedRole = String(uRec.role);
              role = resolvedRole;
              if (typeof window !== 'undefined') {
                localStorage.setItem('user_role', resolvedRole);
              }
            }
          } catch {
            // Ignore fallback error
          }
        }

        // If user has not selected a role yet, DO NOT show application page!
        if (!role) {
          router.replace('/auth/choose-role');
          return;
        }

        // Startup role guard: check existing application before showing program selection
        const normRole = String(role || '').toLowerCase();
        if (normRole === 'startup' || normRole === 'founder') {
          const meRes = await fetch('/api/v1/startups/me', {
            headers: session.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
            cache: 'no-store',
          });
          if (meRes.status === 401) {
            redirectToLogin(true);
            return;
          }
          if (meRes.status === 403 || meRes.status === 404) {
            if (isMounted) {
              setCheckError(null);
              setChecking(false);
            }
            return;
          }
          if (!meRes.ok) {
            if (isMounted) {
              setCheckError('Unable to verify your application status. Please retry.');
              setChecking(false);
            }
            return;
          }
          const meData = await meRes.json();
          const app = meData?.application;
          const appStatus = String(app?.status || '').toLowerCase();
          const appType = String(app?.program_type || app?.application_type || '').toLowerCase();
          const isIncubatorApp = appType.includes('incubator') && !appType.includes('pre');
          const hasOrgOrAssigned =
            Boolean(meData?.has_assigned_dashboard) &&
            (Boolean(meData?.startup?.organization_id) ||
              app?.admission_status === 'dashboard_assigned' ||
              app?.form_data?.dashboard_access_granted === true ||
              appStatus === 'accepted' ||
              appStatus === 'admitted');

          if (hasOrgOrAssigned) {
            if (typeof window === 'undefined' || window.location.pathname !== '/startup/dashboard') {
              router.replace('/startup/dashboard');
            }
            return;
          }
          if (app && appStatus === 'draft') {
            router.replace(isIncubatorApp ? '/programs/incubator' : '/programs/preincubator');
            return;
          }
          if (app && appStatus && appStatus !== 'draft') {
            router.replace(
              `/programs/${isIncubatorApp ? 'incubator' : 'preincubator'}/status${app.id ? `?id=${app.id}` : ''}`
            );
            return;
          }
        }

        if (isMounted) {
          setCheckError(null);
          setChecking(false);
        }
      } catch (err) {
        if (isMounted) {
          setCheckError('Unable to verify your application status. Please retry.');
          setChecking(false);
        }
      }
    };

    verifyAuthAndRole();

    return () => {
      isMounted = false;
    };
  }, [user, authLoading, router, retryTick]);

  if (checkError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full text-center space-y-3 shadow-sm">
          <p className="text-sm font-semibold text-slate-800">{checkError}</p>
          <button
            type="button"
            onClick={() => {
              setCheckError(null);
              setChecking(true);
              setRetryTick((t) => t + 1);
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const handleFormSelect = async (type: 'pre-incubator' | 'incubator') => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('selected_program_type', type);
      }
      await supabase.auth.updateUser({ data: { selected_program: type } }).catch(() => {});
    } catch {}
    if (type === 'pre-incubator') {
      router.push('/programs/preincubator');
    } else {
      router.push('/programs/incubator');
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#f8fafc] overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/4 -left-24 w-[420px] h-[420px] rounded-full bg-cyan-400/35 blur-[120px]" />
        <div className="absolute top-10 -right-24 w-[440px] h-[440px] rounded-full bg-blue-500/25 blur-[130px]" />
      </div>

      <div className="relative z-10 max-w-3xl mx-auto px-6 py-16 text-center">
        <Logo size="lg" href="/" />
        <h1 className="text-4xl font-extrabold text-slate-900 mt-8 mb-4">Choose Your Program</h1>
        <p className="text-slate-600 mb-12">Select the application form that matches your startup stage.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          <button
            onClick={() => handleFormSelect('pre-incubator')}
            className="p-8 rounded-3xl border-2 border-slate-200 bg-white hover:border-blue-400 hover:shadow-xl transition text-left"
          >
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-5">
              <Rocket className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 mb-2">Pre-Incubator</h2>
            <p className="text-sm text-slate-500 mb-6">Early-stage idea validation and startup formation support.</p>
            <span className="inline-flex items-center gap-2 text-blue-600 font-semibold text-sm">
              Apply <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            onClick={() => handleFormSelect('incubator')}
            className="p-8 rounded-3xl border-2 border-slate-200 bg-white hover:border-cyan-400 hover:shadow-xl transition text-left"
          >
            <div className="w-14 h-14 rounded-2xl bg-cyan-100 text-cyan-600 flex items-center justify-center mb-5">
              <Building2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 mb-2">Incubator</h2>
            <p className="text-sm text-slate-500 mb-6">Growth-stage funding, mentorship, and accelerator resources.</p>
            <span className="inline-flex items-center gap-2 text-cyan-600 font-semibold text-sm">
              Apply <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
