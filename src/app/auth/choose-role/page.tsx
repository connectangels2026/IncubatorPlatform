'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Rocket, ArrowRight, Check, CheckCircle2, GraduationCap, TrendingUp } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import { useAuth } from '@/frontend/context/AuthContext';
import Logo from '@/frontend/components/ui/Logo';

export default function ChooseRolePage() {
  const router = useRouter();
  const { refreshOrg } = useAuth();
  const [user, setUser] = useState<any>(null);
  const [selectedRole, setSelectedRole] = useState<'startup' | 'incubator_admin' | 'mentor' | 'investor' | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [userName, setUserName] = useState<string>('');

  // Check if user is authenticated and whether they already selected a role
  useEffect(() => {
    let isMounted = true;

    const checkAuthAndRole = async () => {
      try {
        let { data: { session } } = await supabase.auth.getSession();

        if (!session?.user) {
          const { data: userData } = await supabase.auth.getUser();
          if (userData?.user) {
            session = (await supabase.auth.getSession()).data.session;
          } else {
            // Brief grace period for client auth state restoration
            await new Promise((r) => setTimeout(r, 400));
            const retry = await supabase.auth.getSession();
            session = retry.data.session;
          }
        }

        if (!session?.user) {
          router.replace('/signup');
          return;
        }

        const userEmail = (session.user.email || '').toLowerCase();

        // 1. Super-Admin account shortcut
        if (userEmail === 'shadmannc0516@gmail.com') {
          router.replace('/super-admin/dashboard');
          return;
        }

        const cachedRole = typeof window !== 'undefined' ? localStorage.getItem('user_role') : null;
        let existingRole: string | null = session.user.user_metadata?.role || cachedRole || null;

        // 2. Check profile in users table and organization via /api/v1/auth/me
        try {
          const res = await fetch('/api/v1/auth/me', {
            headers: session.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.user?.role) {
              existingRole = data.user.role;
            }
            if (data?.organization?.id && (data?.user?.role === 'incubator_admin' || data?.user?.role === 'admin' || data?.user?.role === 'incubator')) {
              router.replace(`/incubator?org=${data.organization.id}`);
              return;
            }
          }
        } catch (e) {
          console.warn('Could not query /api/v1/auth/me in choose-role:', e);
        }

        // 3. Direct query fallback to users table
        if (!existingRole && session.user.email) {
          try {
            const { data: uRec } = await supabase
              .from('users')
              .select('role')
              .eq('email', session.user.email)
              .maybeSingle();
            if (uRec?.role) {
              existingRole = uRec.role;
            }
          } catch (e) {
            // Ignore query error
          }
        }

        // IF ROLE IS ALREADY SELECTED: DO NOT SHOW CHOOSE-ROLE PAGE!
        if (existingRole) {
          if (existingRole === 'super-admin' || userEmail === 'shadmannc0516@gmail.com') {
            router.replace('/super-admin/dashboard');
            return;
          }
          if (existingRole === 'startup' || existingRole === 'founder') {
            router.replace('/startup/application');
            return;
          }
          if (existingRole === 'incubator_admin' || existingRole === 'admin' || existingRole === 'incubator') {
            router.replace('/auth/incubator-plans');
            return;
          }
          if (existingRole === 'investor') {
            router.replace('/investor/onboarding');
            return;
          }
          if (existingRole === 'mentor') {
            try {
              const mRes = await fetch('/api/v1/mentors/apply', {
                headers: session.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
              });
              if (mRes.ok) {
                const mData = await mRes.json();
                router.replace(mData?.existingApplication ? '/mentor/dashboard' : '/mentor/application-form');
                return;
              }
            } catch {}
            router.replace('/mentor/application-form');
            return;
          }
          router.replace('/incubator');
          return;
        }

        if (!isMounted) return;

        setUser(session.user);
        // Extract user name from email or user metadata
        const displayName = session.user.user_metadata?.full_name ||
          session.user.user_metadata?.name ||
          session.user.email?.split('@')[0] ||
          'there';
        setUserName(displayName);
        setAuthChecked(true);
      } catch (err) {
        console.error('Auth check error:', err);
        router.replace('/signup');
      }
    };

    checkAuthAndRole();

    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleRoleSelection = async (role: 'startup' | 'incubator_admin' | 'mentor' | 'investor') => {
    if (!user?.id) {
      setError('User ID not found');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSelectedRole(role);

    try {
      // Call the choose-role endpoint with JWT token
      const { data: { session } } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setError('Authentication token not found');
        setSelectedRole(null);
        setIsLoading(false);
        return;
      }

      const response = await fetch('/api/v1/auth/choose-role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          role: role,
        }),
      });

      const data = await response.json();

      if (data.success || data.code === 'ROLE_ALREADY_SET') {
        const assignedRole = data.role || role;
        if (typeof window !== 'undefined') {
          localStorage.setItem('user_role', assignedRole);
        }
        try {
          await supabase.auth.refreshSession();
        } catch {
          // ignore session refresh error
        }
        // Refresh the profile so the new role is available to protected routes.
        await refreshOrg();
        // Redirect based on role or backend suggestion
        const destination =
          data.redirect_to ||
          (assignedRole === 'startup'
            ? '/startup/application'
            : assignedRole === 'investor'
            ? '/investor/onboarding'
            : assignedRole === 'mentor'
            ? '/mentor/application-form'
            : '/auth/incubator-plans');
        router.push(destination);
      } else {
        setError(data.error || data.message || 'Failed to select role');
        setSelectedRole(null);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred');
      setSelectedRole(null);
    } finally {
      setIsLoading(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-600 text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  const roleCards = [
    {
      key: 'startup' as const,
      title: "I'm a Startup",
      description: 'Looking for funding, mentorship, and resources to accelerate your growth',
      benefits: ['Access to funding', 'Expert mentorship', 'Demo day access'],
      icon: Rocket,
      topBar: 'bg-blue-500',
      iconTile: 'bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-xs shadow-blue-500/20',
      checkClass: 'bg-blue-50 text-blue-600',
      hoverStyle: 'hover:border-blue-400 hover:shadow-lg hover:shadow-blue-500/12 focus-visible:border-blue-500 focus-visible:shadow-lg focus-visible:shadow-blue-500/12 focus-visible:ring-blue-500/25',
      selectedRing: 'border-blue-500 shadow-lg shadow-blue-500/15',
      ctaHover: 'group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 group-focus-visible:bg-blue-600 group-focus-visible:text-white group-focus-visible:border-blue-600',
      ctaSelected: 'bg-blue-600 text-white border-blue-600',
      badgeCheck: 'bg-blue-600',
    },
    {
      key: 'incubator_admin' as const,
      title: "I'm an Incubator",
      description: 'Running an accelerator or incubator program to support startups',
      benefits: ['Manage applications', 'Track portfolios', 'Admin dashboard'],
      icon: Building2,
      isFeatured: true,
      topBar: 'bg-gradient-to-r from-cyan-400 to-blue-500',
      iconTile: 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-xs shadow-cyan-500/25',
      checkClass: 'bg-cyan-50 text-cyan-600',
      hoverStyle: 'hover:shadow-xl hover:shadow-cyan-500/25 focus-visible:shadow-xl focus-visible:shadow-cyan-500/25 focus-visible:ring-cyan-500/30',
      selectedRing: 'shadow-xl shadow-cyan-500/30',
      ctaHover: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-transparent hover:opacity-95',
      ctaSelected: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-transparent',
      badgeCheck: 'bg-cyan-600',
    },
    {
      key: 'mentor' as const,
      title: "I'm a Mentor",
      description: 'Guide cohort startups, share domain expertise, and host office hours',
      benefits: ['Mentor cohort startups', 'Manage availability slots', 'Track session feedback'],
      icon: GraduationCap,
      topBar: 'bg-emerald-500',
      iconTile: 'bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-xs shadow-emerald-500/20',
      checkClass: 'bg-emerald-50 text-emerald-600',
      hoverStyle: 'hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-500/12 focus-visible:border-emerald-500 focus-visible:shadow-lg focus-visible:shadow-emerald-500/12 focus-visible:ring-emerald-500/25',
      selectedRing: 'border-emerald-500 shadow-lg shadow-emerald-500/15',
      ctaHover: 'group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 group-focus-visible:bg-emerald-600 group-focus-visible:text-white group-focus-visible:border-emerald-600',
      ctaSelected: 'bg-emerald-600 text-white border-emerald-600',
      badgeCheck: 'bg-emerald-600',
    },
    {
      key: 'investor' as const,
      title: "I'm an Investor",
      description: 'Discover vetted startups, evaluate deal flow, and manage your portfolio',
      benefits: ['Curated deal flow', 'Startup diligence', 'Portfolio tracking'],
      icon: TrendingUp,
      topBar: 'bg-violet-500',
      iconTile: 'bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-xs shadow-violet-500/20',
      checkClass: 'bg-violet-50 text-violet-600',
      hoverStyle: 'hover:border-violet-400 hover:shadow-lg hover:shadow-violet-500/12 focus-visible:border-violet-500 focus-visible:shadow-lg focus-visible:shadow-violet-500/12 focus-visible:ring-violet-500/25',
      selectedRing: 'border-violet-500 shadow-lg shadow-violet-500/15',
      ctaHover: 'group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-600 group-focus-visible:bg-violet-600 group-focus-visible:text-white group-focus-visible:border-violet-600',
      ctaSelected: 'bg-violet-600 text-white border-violet-600',
      badgeCheck: 'bg-violet-600',
    },
  ];

  return (
    <div className="relative min-h-screen lg:h-screen bg-[#f8fafc] flex flex-col px-5 sm:px-8 lg:px-10 py-6 overflow-x-hidden lg:overflow-hidden font-sans">
      {/* Ambient background glow spots (restored original) */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/4 -left-24 w-[420px] h-[420px] rounded-full bg-cyan-400/35 blur-[120px]" />
        <div className="absolute top-10 -right-24 w-[440px] h-[440px] rounded-full bg-blue-500/25 blur-[130px]" />
        <div className="absolute -bottom-24 -left-20 w-[420px] h-[420px] rounded-full bg-blue-400/30 blur-[120px]" />
        <div className="absolute -bottom-24 -right-24 w-[460px] h-[460px] rounded-full bg-cyan-300/35 blur-[130px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.35)_1.2px,transparent_0)] [background-size:24px_24px]" />
      </div>

      <div className="relative z-10 w-full max-w-[1200px] mx-auto flex-1 flex flex-col">
        {/* Logo aligned with the card grid */}
        <div className="shrink-0">
          <Logo size="lg" href="/" />
        </div>

        {/* Vertically Centered Content */}
        <div className="flex-1 flex flex-col justify-center py-6 lg:py-0">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-slate-900 leading-tight mb-2">
              What brings you here?
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Choose your role to get started. You can update this later in your account settings.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl font-medium">
              {error}
            </div>
          )}

          {/* Role Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {roleCards.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedRole === card.key;
              const isFeatured = Boolean((card as any).isFeatured);
              return (
                <button
                  key={card.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleRoleSelection(card.key)}
                  disabled={isLoading}
                  className={`group relative flex flex-col h-full p-6 pt-7 rounded-2xl border overflow-hidden text-left transition-all duration-200 ease-out hover:-translate-y-1 focus-visible:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                    isFeatured
                      ? `bg-gradient-to-b from-[#ECFEFF] via-white to-white border-cyan-300/70 shadow-sm shadow-cyan-500/10 ${
                          isSelected ? card.selectedRing : ''
                        } ${card.hoverStyle}`
                      : `bg-white ${
                          isSelected ? card.selectedRing : 'border-slate-200/80 shadow-xs'
                        } ${card.hoverStyle}`
                  } ${isLoading ? 'opacity-60 cursor-not-allowed hover:translate-y-0' : ''}`}
                >
                  <div className="contents">
                    {/* 3px top accent line */}
                    <span className={`absolute inset-x-0 top-0 h-[3px] ${card.topBar}`} aria-hidden="true" />

                    {/* One subtle shine sweep on hover (Incubator card only) */}
                    {isFeatured && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/55 to-transparent -skew-x-12"
                      />
                    )}

                    {/* Popular pill on Incubator card */}
                    {isFeatured && !isSelected && (
                      <span className="absolute top-4 right-4 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gradient-to-r from-cyan-500/10 to-blue-500/10 text-cyan-700 border border-cyan-400/40">
                        Popular
                      </span>
                    )}

                    {/* Selected check badge */}
                    {isSelected && (
                      <div className={`absolute top-4 right-4 w-5 h-5 rounded-full ${card.badgeCheck} flex items-center justify-center shadow-xs`}>
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}

                    {/* Gradient Icon Tile */}
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 shrink-0 ${card.iconTile}`}>
                      <Icon className="w-5 h-5" />
                    </div>

                    {/* Title & Description */}
                    <h3 className="text-base font-bold text-slate-900 mb-1.5">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 mb-5">
                      {card.description}
                    </p>

                    {/* Benefits List with Check icons */}
                    <ul className="space-y-2 mb-6">
                      {card.benefits.map((benefit) => (
                        <li key={benefit} className="flex items-center gap-2 text-xs text-slate-600">
                          <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${card.checkClass}`}>
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Full-width Select Button */}
                    <div
                      className={`mt-auto w-full h-10 px-4 rounded-xl border flex items-center justify-between text-xs font-semibold transition-all duration-200 ${
                        isSelected
                          ? card.ctaSelected
                          : isFeatured
                          ? card.ctaHover
                          : `bg-slate-50 border-slate-200/80 text-slate-700 ${card.ctaHover}`
                      }`}
                    >
                      <span>{isSelected ? 'Selected' : 'Select'}</span>
                      <ArrowRight className={`w-4 h-4 transition-transform duration-200 ${isSelected ? 'translate-x-1' : 'group-hover:translate-x-1 group-focus-visible:translate-x-1'}`} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Loading State */}
          {isLoading && selectedRole && (
            <div className="mt-5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-blue-600">
              <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <span>Setting up your account...</span>
            </div>
          )}

          {/* Info Text */}
          <p className="text-xs text-slate-500 text-center mt-6">
            You can change your role later in account settings
          </p>
        </div>
      </div>
    </div>
  );
}
