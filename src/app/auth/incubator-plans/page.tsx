'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/backend/lib/supabase';
import { useAuth } from '@/frontend/context/AuthContext';
import {
  Check,
  Rocket,
  Zap,
  Crown,
  ArrowRight,
  ArrowLeft,
  Users,
  HelpCircle,
  Building2,
  ChevronRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Logo from '@/frontend/components/ui/Logo';

interface Plan {
  id: string;
  name: string;
  badge?: string;
  popular?: boolean;
  priceMonthly: number;
  priceAnnual: number;
  currency: string;
  description: string;
  customPriceLabel?: string;
  limits: Array<{ label: string; value: string; icon: React.ReactNode }>;
  features: string[];
  ctaText: string;
  ctaStyle: 'outline' | 'gradient' | 'navy';
  icon: React.ReactNode;
}

const FEATURE_LABELS: Record<string, string> = {
  csv_export: 'CSV Export & Reporting',
  mentorship: '1-on-1 Mentorship CRM',
  ai_features: 'AI Evaluation & Matching',
  api_access: 'Dedicated REST API Access',
  reports: 'Cohort & Executive Reports',
  evaluations: 'Application Evaluations',
};

function mapTierRowToPlan(row: any): Plan {
  const key = String(row.tier_name || '').toLowerCase();
  const isPro = key === 'pro' || key === 'incubator_pro';
  const isEnt = key.includes('enterprise');
  const monthly = Number(row.monthly_price ?? 0);
  const annual = row.annual_price !== null && row.annual_price !== undefined ? Number(row.annual_price) : monthly;
  const currency = String(row.currency || 'INR').toUpperCase();
  const feats = row.features && typeof row.features === 'object' && !Array.isArray(row.features) ? row.features : {};
  const enabledFeatures = Object.entries(feats)
    .filter(([, val]) => Boolean(val))
    .map(([k]) => FEATURE_LABELS[k] || k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));

  return {
    id: key,
    name: row.display_name || row.tier_name || 'Plan',
    badge: isPro ? '★ MOST POPULAR' : undefined,
    popular: isPro,
    priceMonthly: monthly,
    priceAnnual: annual,
    currency,
    description: row.description || 'Incubator subscription plan.',
    limits: [
      {
        label: 'Startups Allowed',
        value: row.max_startups === null || row.max_startups === undefined ? 'Unlimited' : `Up to ${row.max_startups}`,
        icon: <Building2 className={`w-4 h-4 ${isEnt ? 'text-amber-500' : isPro ? 'text-blue-600' : 'text-slate-500'}`} />,
      },
      {
        label: 'Mentors Allowed',
        value: row.max_mentors === null || row.max_mentors === undefined ? 'Unlimited' : `Up to ${row.max_mentors}`,
        icon: <Users className={`w-4 h-4 ${isEnt ? 'text-amber-500' : isPro ? 'text-blue-600' : 'text-slate-500'}`} />,
      },
    ],
    features: enabledFeatures.length > 0 ? enabledFeatures : ['Standard Incubator Portal Access'],
    ctaText: isEnt ? 'Contact Enterprise Sales' : `Choose ${row.display_name || 'Plan'}`,
    ctaStyle: isPro ? 'gradient' : isEnt ? 'navy' : 'outline',
    icon: isEnt
      ? <Crown className="w-6 h-6 text-amber-500" />
      : isPro
      ? <Zap className="w-6 h-6 text-blue-600" />
      : <Rocket className="w-6 h-6 text-slate-700" />,
  };
}

function formatMoney(amount: number, currency: string) {
  if (currency === 'USD') return `$${amount.toLocaleString('en-US')}`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

const faqs = [
  {
    question: 'Can I upgrade or downgrade my incubator plan later?',
    answer: 'Yes, you can seamlessly scale your plan up or down at any time from your incubator administrative settings dashboard.',
  },
  {
    question: 'How are mentor and startup limits calculated?',
    answer: 'Limits are based on active accounts currently enrolled in your cohorts. Archived cohorts do not count against your active limit.',
  },
  {
    question: 'Is custom billing and invoicing available for Enterprise plans?',
    answer: 'Absolutely. We support PO invoicing, wire transfers, custom procurement schedules, and university vendor setups.',
  },
];

export default function IncubatorPlansPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<string>('free');
  const [isRoleVerified, setIsRoleVerified] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/pricing/public', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!active || !json?.success || !Array.isArray(json.data)) return;
        const mapped = json.data.map(mapTierRowToPlan);
        setPlans(mapped);
        if (mapped.length > 0) {
          setSelectedPlan((prev) => (mapped.some((p: Plan) => p.id === prev) ? prev : mapped[0].id));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Restore previously selected plan and billing cycle after re-login
  useEffect(() => {
    const savedTier = typeof window !== 'undefined' ? localStorage.getItem('org_tier') : null;
    const savedBilling = typeof window !== 'undefined' ? localStorage.getItem('org_billing_cycle') : null;
    if (savedTier) {
      setSelectedPlan(savedTier);
    }
    if (savedBilling === 'monthly' || savedBilling === 'annual') {
      setBillingCycle(savedBilling as 'monthly' | 'annual');
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const verifyRole = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.user) {
          if (!authLoading && !user) {
            router.replace('/login?redirect=/auth/incubator-plans');
          }
          return;
        }

        // Check if role is selected
        let role = session.user.user_metadata?.role || (user as any)?.role || null;

        if (!role) {
          try {
            const res = await fetch('/api/v1/auth/me', {
              headers: session.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
            });
            if (res.ok) {
              const data = await res.json();
              role = data?.user?.role || null;
            }
          } catch (e) {
            console.warn('Error checking role:', e);
          }
        }

        // If user has not selected a role yet, DO NOT show pricing page!
        if (!role) {
          router.replace('/auth/choose-role');
          return;
        }

        if (isMounted) {
          setIsRoleVerified(true);
        }
      } catch (err) {
        router.replace('/auth/choose-role');
      }
    };

    verifyRole();

    return () => {
      isMounted = false;
    };
  }, [user, authLoading, router]);

  const handleSelectPlan = (tier: string) => {
    router.push(`/auth/signup-incubator?tier=${encodeURIComponent(tier)}&billing=${billingCycle}`);
  };

  if (!isRoleVerified) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#f8fafc] text-slate-800 font-sans overflow-hidden py-3 px-4 sm:px-6 lg:px-8">
      {/* Background radial gradient glow spots matching platform aesthetic */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/4 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-cyan-400/25 rounded-full blur-3xl opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1/3 right-0 translate-x-1/3 w-[700px] h-[700px] bg-blue-500/20 rounded-full blur-3xl opacity-60"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.3)_1px,transparent_0)] [background-size:24px_24px] pointer-events-none"
      />

      <div className="relative max-w-6xl mx-auto z-10">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/60">
          <Logo size="lg" href="/" />
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-[#1A2151] px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        {/* Header Section */}
        <div className="text-center max-w-[880px] mx-auto mb-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-[11px] font-medium mb-1.5 shadow-xs">
            <Sparkles className="w-3 h-3 text-blue-600" />
            <span>Incubator Operating Infrastructure</span>
          </div>

          <h1 className="text-[26px] sm:text-[32px] leading-tight font-extrabold text-[#1A2151] tracking-tight mb-1">
            Scale Your Cohorts with the Right Tier
          </h1>

          <p className="text-xs sm:text-[13px] text-slate-600 font-normal leading-snug max-w-3xl mx-auto sm:whitespace-nowrap">
            Choose your deployment capacity to manage applications, allocate mentors, and track cohort startup milestones.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="mt-2.5 inline-flex items-center p-0.5 bg-slate-200/70 rounded-full border border-slate-300/60 shadow-inner">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'bg-white text-[#1A2151] shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                billingCycle === 'annual'
                  ? 'bg-[#1A2151] text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Annual Billing</span>
              <span className="bg-cyan-400 text-[#1A2151] text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                Save 20%
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="max-w-[880px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch pt-2 pb-5">
          {plansLoading ? (
            [1, 2].map((i) => (
              <div key={i} className="rounded-2xl bg-white border border-slate-200 p-5 h-80 animate-pulse space-y-4">
                <div className="h-6 w-32 bg-slate-200 rounded" />
                <div className="h-9 w-28 bg-slate-200 rounded" />
                <div className="h-14 bg-slate-100 rounded-xl" />
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-4 bg-slate-100 rounded" />
                  <div className="h-4 bg-slate-100 rounded" />
                </div>
              </div>
            ))
          ) : plans.map((plan) => {
            const isPro = plan.popular;
            const isEnt = plan.id.includes('enterprise');
            const isFree = plan.id === 'free' || plan.id === 'free_tier';
            const price = billingCycle === 'annual' ? plan.priceAnnual : plan.priceMonthly;

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between h-full rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 ${
                  isEnt
                    ? 'bg-gradient-to-b from-[#ECFEFF]/75 via-white to-white border-2 border-[#1A2151] shadow-lg shadow-slate-900/10'
                    : isPro
                    ? 'bg-white ring-2 ring-blue-600 z-10 shadow-xl shadow-blue-500/15'
                    : isFree
                    ? 'bg-white border border-slate-200/90 shadow-xs hover:shadow-md'
                    : selectedPlan === plan.id
                    ? 'bg-white ring-2 ring-blue-600 z-10 shadow-xl shadow-blue-500/15'
                    : 'bg-white border border-slate-200/80 shadow-sm hover:shadow-md'
                }`}
              >
                {/* Badge for Featured / Enterprise Plan */}
                {(isEnt || plan.badge) && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    {isEnt ? (
                      <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#1A2151] text-cyan-300 text-[10px] font-semibold tracking-wide shadow-md shadow-slate-900/20 whitespace-nowrap">
                        Best for scale
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-0.5 rounded-full bg-gradient-to-r from-[#0066ff] to-[#00d4ff] text-white text-[11px] font-semibold shadow-md shadow-blue-500/30 whitespace-nowrap">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex-1 flex flex-col">
                  {/* Row 1: Title & Description */}
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`p-1.5 rounded-xl ${isEnt ? 'bg-cyan-50 border border-cyan-200/60' : isPro ? 'bg-blue-50' : 'bg-slate-100'}`}>
                        {plan.icon}
                      </div>
                      <h2 className="text-lg font-bold text-[#1A2151]">{plan.name}</h2>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 leading-snug mb-3 min-h-[34px]">
                    {plan.description}
                  </p>

                  {/* Row 2: Price + reserved billing note line */}
                  <div className="mb-3 pb-3 border-b border-slate-100">
                    <div className="flex items-baseline gap-1">
                      <span className="text-[30px] leading-none font-extrabold text-[#1A2151] tracking-tight tabular-nums">
                        {formatMoney(price, plan.currency)}
                      </span>
                      <span className="text-slate-500 font-medium text-xs">/ month</span>
                    </div>
                    <p className="text-[11px] font-semibold mt-1 min-h-[16px] text-blue-600">
                      {billingCycle === 'annual' && price > 0
                        ? `Billed annually (${formatMoney(price * 12, plan.currency)}/yr)`
                        : '\u00A0'}
                    </p>
                  </div>

                  {/* Row 3: Limits in one row (2 chips) */}
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    {plan.limits.map((limit, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50/90 rounded-lg px-2.5 py-1.5 border border-slate-200/70 flex items-center justify-between gap-1.5 min-w-0 text-[11px]"
                      >
                        <span className="flex items-center gap-1 text-slate-600 truncate">
                          {limit.icon}
                          <span className="truncate">{limit.label.replace(' Allowed', '')}</span>
                        </span>
                        <span className="font-bold text-[#1A2151] shrink-0">
                          {limit.value.replace('Up to ', '≤')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Row 4: Features (2 columns) */}
                  <div className="mb-4 flex-1">
                    <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                      Included capabilities
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                      {plan.features.map((feature, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 min-w-0">
                          <div
                            className={`mt-0.5 rounded-full p-0.5 shrink-0 ${
                              isEnt ? 'bg-cyan-100 text-cyan-700' : isPro ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'
                            }`}
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                          <span className="text-xs text-slate-700 font-medium leading-snug">
                            {feature}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row 5: CTA Buttons (42px height) */}
                <div className="pt-1">
                  {plan.ctaStyle === 'gradient' && (
                    <button
                      onClick={() => { setSelectedPlan(plan.id); handleSelectPlan(plan.id); }}
                      className="w-full h-[42px] group inline-flex items-center justify-center gap-2 px-5 rounded-xl text-white font-bold text-sm bg-gradient-to-r from-[#0066ff] to-[#00d4ff] hover:opacity-95 active:scale-[0.98] transition-all shadow-lg shadow-blue-500/25 cursor-pointer"
                    >
                      <span>{plan.ctaText}</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  )}

                  {plan.ctaStyle === 'outline' && (
                    <button
                      onClick={() => { setSelectedPlan(plan.id); handleSelectPlan(plan.id); }}
                      className="w-full h-[42px] inline-flex items-center justify-center gap-2 px-5 rounded-xl text-[#1A2151] font-bold text-sm border-2 border-slate-300 hover:border-[#1A2151] hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <span>{plan.ctaText}</span>
                    </button>
                  )}

                  {plan.ctaStyle === 'navy' && (
                    <button
                      onClick={() => { setSelectedPlan(plan.id); handleSelectPlan(plan.id); }}
                      className="w-full h-[42px] inline-flex items-center justify-center gap-2 px-5 rounded-xl text-white font-bold text-sm bg-[#1A2151] hover:bg-[#252e6d] active:scale-[0.98] transition-all shadow-lg shadow-slate-900/10 cursor-pointer"
                    >
                      <span>{plan.ctaText}</span>
                      <ChevronRight className="w-4 h-4 text-slate-300" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Enterprise Trust Banner */}
        <div className="max-w-[880px] mx-auto bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-md shadow-slate-200/40 flex flex-col md:flex-row items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-50 rounded-2xl text-blue-600 hidden sm:block shrink-0">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1A2151]">
                Need custom university or state-level incubator cluster deployments?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                We offer custom compliance, multi-tenancy, data migrations, and university vendor setups.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleSelectPlan('enterprise')}
            className="whitespace-nowrap px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#1A2151] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Talk to Enterprise Team
          </button>
        </div>

        {/* Frequently Asked Questions */}
        <div className="max-w-[880px] mx-auto pb-8">
          <div className="text-center mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#1A2151]">Frequently Asked Questions</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">Common questions about incubator subscriptions and limits.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {faqs.map((faq, index) => (
              <div key={index} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col h-full">
                <div className="flex items-start gap-2 mb-2 text-[#1A2151] font-bold text-xs sm:text-sm">
                  <HelpCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <h4>{faq.question}</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pl-6">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
