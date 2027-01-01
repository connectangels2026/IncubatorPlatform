'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Calendar,
  ChevronDown,
  Clock,
  DollarSign,
  FileText,
  Layers,
  Loader2,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/frontend/context/AuthContext';
import { apiClient } from '@/services/apiClient';
import { supabase } from '@/backend/lib/supabase';
import { Sidebar } from '@/frontend/components/layouts/Sidebar';
import { IncubatorTopBar } from '@/frontend/components/incubator/IncubatorTopBar';
import StartupLogo from '@/frontend/components/ui/StartupLogo';
import { isOnePagerUpdateDue } from '@/shared/compliance';
import dynamic from 'next/dynamic';

const OnePagersSection = dynamic(
  () => import('@/frontend/components/incubator/OnePagersSection').then((m) => m.OnePagersSection),
  {
    ssr: false,
    loading: () => (
      <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading one-pagers...
      </div>
    ),
  }
);

interface DashboardStats {
  total_startups: number;
  active_startups: number;
  dashboards_assigned: number;
  capital_raised: number;
  graduation_rate: number;
  mentors_allocated: number;
}

interface StartupRow {
  id: string;
  startup_name?: string;
  name?: string;
  logo_url?: string | null;
  industry?: string | null;
  sector?: string | null;
  stage?: string | null;
  status?: string | null;
  funding_ask?: number | string | null;
  funding_raised?: number | string | null;
  lead_score?: number | null;
  score?: number | null;
  milestone_progress?: number | null;
  progress?: number | null;
  cohort?: string | null;
  batch?: string | null;
  incubation_start_date?: string | null;
  lead_mentor_name?: string | null;
  mentor_name?: string | null;
  one_pager_updated_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

interface MentorRow {
  id: string;
  full_name?: string | null;
  name?: string | null;
  expertise?: string | string[] | null;
  title?: string | null;
  organization?: string | null;
  is_available?: boolean;
  is_active?: boolean;
  open_slots_this_week?: number;
  upcoming_sessions_count?: number;
  user?: {
    full_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    profile_picture_url?: string | null;
  } | null;
}

interface EventRow {
  id: string;
  title?: string;
  name?: string;
  date?: string;
  event_date?: string;
  start_date?: string;
  location?: string;
  venue?: string;
  description?: string;
}

function formatMoney(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'string' && /[$₹€£]/.test(val)) return val;
  const num = Number(val);
  if (Number.isNaN(num) || num <= 0) return '$0';
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${Math.round(num / 1_000)}K`;
  return `$${num.toLocaleString()}`;
}

function stageBadgeClass(stage: string): string {
  const s = stage.toLowerCase();
  if (s.includes('demo') || s.includes('graduat') || s.includes('exit')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s.includes('scal') || s.includes('growth')) {
    return 'bg-cyan-50 text-cyan-700 border-cyan-200';
  }
  if (s.includes('valid') || s.includes('mvp') || s.includes('seed')) {
    return 'bg-sky-50 text-sky-700 border-sky-200';
  }
  if (s.includes('idea')) {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  return 'bg-slate-50 text-slate-700 border-slate-200';
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M';
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, organization } = useAuth();

  const orgName = organization?.name || 'Incubator Workspace';
  const [activeOrgName, setActiveOrgName] = useState<string>(orgName);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [startups, setStartups] = useState<StartupRow[]>([]);
  const [mentors, setMentors] = useState<MentorRow[]>([]);
  const [mentorsTotal, setMentorsTotal] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [acceptedApps, setAcceptedApps] = useState(0);
  const [totalApplicants, setTotalApplicants] = useState(0);
  const [mentorSyncs, setMentorSyncs] = useState(0);
  const [nextEvent, setNextEvent] = useState<EventRow | null>(null);

  const [selectedCohort, setSelectedCohort] = useState<string>('ALL');
  const [selectedSector, setSelectedSector] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnePagerModal, setShowOnePagerModal] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (organization?.name) setActiveOrgName(organization.name);
  }, [organization?.name]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // Role guard: redirect non-incubator applicants/startups to their proper portal
  useEffect(() => {
    const verifyAccess = async () => {
      if (!user) return;
      const role = String((user as any)?.role || (user as any)?.user_metadata?.role || '').toLowerCase();
      const isSuperAdmin =
        role === 'super-admin' ||
        role === 'super_admin' ||
        user?.email?.toLowerCase() === 'shadmannc0516@gmail.com';
      const isStartupRole = role === 'startup' || role === 'founder';
      const isIncubator =
        !isSuperAdmin &&
        !isStartupRole &&
        (role === 'admin' ||
          role === 'incubator_admin' ||
          role === 'incubator' ||
          Boolean(organization?.id || (user as any)?.organization_id));

      if (isSuperAdmin || isIncubator) return;

      if (!isStartupRole) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const meRes = await fetch('/api/v1/auth/me', {
            headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          });
          if (meRes.ok) {
            const meData = await meRes.json();
            const liveRole = String(meData?.user?.role || '').toLowerCase();
            if (meData?.organization?.id || ['admin', 'incubator_admin', 'incubator'].includes(liveRole)) {
              if (meData?.organization?.name) setActiveOrgName(meData.organization.name);
              return;
            }
            if (liveRole === 'pending_incubator' || role === 'pending_incubator' || role === 'incubator_admin') {
              router.replace('/auth/signup-incubator');
              return;
            }
          }
        } catch {}
      }

      if (!role) {
        router.replace('/auth/choose-role');
        return;
      }
      if (role === 'pending_incubator' || role === 'incubator_admin') {
        router.replace('/auth/signup-incubator');
        return;
      }
      if (isStartupRole) {
        router.replace('/startup/dashboard');
        return;
      }
    };
    verifyAccess();
  }, [user, organization, router]);

  // Fetch all dashboard data in parallel from existing APIs
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [statsRes, startupsRes, mentorsRes, appsRes, eventsRes] = await Promise.all([
          apiClient.get('/incubator/startups/stats').catch(() => null),
          apiClient.get('/startups', { params: { limit: 100, page: 1 } }).catch(() => null),
          apiClient.get('/mentors').catch(() => null),
          apiClient.get('/applications', { params: { limit: 200 } }).catch(() => null),
          apiClient.get('/events').catch(() => null),
        ]);
        if (!active) return;

        if (statsRes?.data?.data) setStats(statsRes.data.data);

        const stList: StartupRow[] = Array.isArray(startupsRes?.data?.data)
          ? startupsRes!.data.data
          : [];
        setStartups(stList);

        const mList: MentorRow[] = Array.isArray(mentorsRes?.data?.data)
          ? mentorsRes!.data.data
          : [];
        setMentors(mList);
        setMentorsTotal(typeof mentorsRes?.data?.total === 'number' ? mentorsRes!.data.total : mList.length);
        const totalSyncs = mList.reduce(
          (sum, m) => sum + (Number((m as any).upcoming_sessions_count) || 0),
          0
        );
        setMentorSyncs(totalSyncs);

        const appsList: any[] = Array.isArray(appsRes?.data?.data) ? appsRes!.data.data : [];
        const totalApps = typeof appsRes?.data?.total === 'number' ? appsRes!.data.total : appsList.length;
        setTotalApplicants(totalApps);
        setPendingReviews(
          appsList.filter((a) =>
            ['submitted', 'pending', 'under_review', 'in_review'].includes(
              String(a?.status || '').toLowerCase()
            )
          ).length
        );
        setAcceptedApps(
          appsList.filter((a) =>
            ['accepted', 'admitted', 'approved'].includes(String(a?.status || '').toLowerCase())
          ).length
        );

        const evtList: EventRow[] = Array.isArray(eventsRes?.data?.data) ? eventsRes!.data.data : [];
        const now = Date.now();
        const upcoming = evtList
          .map((e) => ({ e, ts: Date.parse(e.date || e.event_date || e.start_date || '') }))
          .filter((x) => !Number.isNaN(x.ts) && x.ts >= now - 86_400_000)
          .sort((a, b) => a.ts - b.ts);
        setNextEvent(upcoming[0]?.e || evtList[0] || null);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [organization?.id]);

  // Derive cohorts, sectors, filtered rows, one-pager health
  const cohorts = useMemo(() => {
    const set = new Set<string>();
    startups.forEach((s) => {
      const label = s.cohort || s.batch || (s.incubation_start_date ? s.incubation_start_date.slice(0, 4) : '');
      if (label) set.add(String(label));
    });
    return Array.from(set).sort().reverse();
  }, [startups]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    startups.forEach((s) => {
      const sec = (s.sector || s.industry || '').trim();
      if (sec) set.add(sec);
    });
    return ['All', ...Array.from(set).slice(0, 5)];
  }, [startups]);

  const filteredStartups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return startups.filter((s) => {
      const name = String(s.startup_name || s.name || '').toLowerCase();
      const sector = String(s.sector || s.industry || '');
      const mentor = String(s.lead_mentor_name || s.mentor_name || '').toLowerCase();
      const cohort = String(s.cohort || s.batch || (s.incubation_start_date ? s.incubation_start_date.slice(0, 4) : ''));

      if (selectedCohort !== 'ALL' && cohort !== selectedCohort) return false;
      if (selectedSector !== 'All' && sector.toLowerCase() !== selectedSector.toLowerCase()) return false;
      if (q && !name.includes(q) && !sector.toLowerCase().includes(q) && !mentor.includes(q)) return false;
      return true;
    });
  }, [startups, selectedCohort, selectedSector, searchQuery]);

  const onePagerHealth = useMemo(() => {
    if (startups.length === 0) return { upToDate: 0, total: 0, due: 0, pct: 0 };
    let due = 0;
    startups.forEach((s) => {
      const last = s.one_pager_updated_at || s.updated_at || s.created_at;
      if (isOnePagerUpdateDue({ one_pager_updated_at: last } as any)) due += 1;
    });
    const upToDate = Math.max(0, startups.length - due);
    return {
      upToDate,
      total: startups.length,
      due,
      pct: Math.round((upToDate / startups.length) * 100),
    };
  }, [startups]);

  const acceptanceRate = totalApplicants > 0 ? ((acceptedApps / totalApplicants) * 100).toFixed(1) : '0.0';

  const demoDayMeta = useMemo(() => {
    if (!nextEvent) return { headline: 'Not Set', sub: 'No upcoming event scheduled' };
    const raw = nextEvent.date || nextEvent.event_date || nextEvent.start_date;
    const ts = raw ? Date.parse(raw) : NaN;
    if (Number.isNaN(ts)) return { headline: 'Scheduled', sub: nextEvent.location || nextEvent.venue || 'Venue TBD' };
    const days = Math.max(0, Math.ceil((ts - Date.now()) / 86_400_000));
    const dateStr = new Date(ts).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
    return {
      headline: days === 0 ? 'Today' : `${days} Days`,
      sub: [dateStr, nextEvent.location || nextEvent.venue].filter(Boolean).join(' • '),
    };
  }, [nextEvent]);

  const handleSendReminders = async () => {
    if (sendingReminders) return;
    setSendingReminders(true);
    try {
      const res = await apiClient.post('/cron/one-pager-reminder');
      showToast(
        res.data?.success
          ? `Reminders sent: ${res.data.sent ?? 0} (skipped: ${res.data.skipped ?? 0})`
          : 'Reminders triggered.'
      );
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to send reminders');
    } finally {
      setSendingReminders(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 font-sans flex">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2.5 text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        <IncubatorTopBar
          breadcrumbs={[{ label: 'Dashboard', href: '/incubator' }, { label: 'Overview' }]}
          orgNameOverride={activeOrgName}
        />

        <main className="w-full px-4 sm:px-6 lg:px-8 py-5 space-y-5">
          {/* Sub-header control strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <select
                  value={selectedCohort}
                  onChange={(e) => setSelectedCohort(e.target.value)}
                  className="appearance-none h-9 pl-3.5 pr-8 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                >
                  <option value="ALL">All Cohorts</option>
                  {cohorts.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/incubator/applications"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200/90 text-amber-800 text-xs font-semibold transition"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>{pendingReviews} Pending Reviews</span>
              </Link>
              <Link
                href="/incubator/mentors"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200/90 text-indigo-700 text-xs font-semibold transition"
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>{mentorSyncs} Mentor Syncs</span>
              </Link>
            </div>
          </div>

          {/* Main 12-col layout */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT: KPI Row + Cohort Startup Pipeline */}
            <div className="xl:col-span-8 2xl:col-span-9 space-y-5 min-w-0">
              {/* 4 KPI Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>Active Cohorts</span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-2 tracking-tight">
                    {loading ? '—' : cohorts.length > 0 ? `${cohorts.length} ${cohorts.length === 1 ? 'Batch' : 'Batches'}` : `${stats?.active_startups ?? 0} Active`}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {stats?.total_startups ?? startups.length} startups onboarded
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                    <span>Total Funding</span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-2 tracking-tight tabular-nums">
                    {loading ? '—' : formatMoney(stats?.capital_raised ?? 0)}
                  </div>
                  <div className="mt-1">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-100">
                      {stats?.graduation_rate ?? 0}% graduated
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
                    <span>Acceptance Rate</span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-2 tracking-tight tabular-nums">
                    {loading ? '—' : `${acceptanceRate}%`}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {acceptedApps} accepted / {totalApplicants} applicants
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Demo Day</span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-2 tracking-tight">
                    {loading ? '—' : demoDayMeta.headline}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 truncate" title={demoDayMeta.sub}>
                    {demoDayMeta.sub}
                  </p>
                </div>
              </div>

              {/* Cohort Startup Pipeline Table Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="p-5 pb-4 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-base font-bold text-slate-900 tracking-tight">
                        Cohort Startup Pipeline
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold border border-slate-200/80">
                        {filteredStartups.length} Active
                      </span>
                    </div>
                    <Link
                      href="/incubator/startups"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition shrink-0"
                    >
                      <span>View full board</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Search + Sector filter pills */}
                  <div className="flex flex-col md:flex-row md:items-center gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Filter startups by name, mentor, or sector..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9 pl-9 pr-8 rounded-xl bg-slate-50/70 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {sectors.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {sectors.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setSelectedSector(sec)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer border ${
                              selectedSector === sec
                                ? 'bg-[#1e1b4b] text-white border-[#1e1b4b]'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {sec}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-y border-slate-100 bg-slate-50/60 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-5">Startup</th>
                        <th className="py-2.5 px-4">Stage</th>
                        <th className="py-2.5 px-4">Target Ask</th>
                        <th className="py-2.5 px-4">Progress</th>
                        <th className="py-2.5 px-4">Score</th>
                        <th className="py-2.5 px-5">Lead Mentor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {loading ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                            Loading cohort startups...
                          </td>
                        </tr>
                      ) : filteredStartups.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-500">
                            No startups match your filters yet.{' '}
                            <Link href="/incubator/startups" className="text-indigo-600 font-semibold hover:underline">
                              Manage startups
                            </Link>
                          </td>
                        </tr>
                      ) : (
                        filteredStartups.slice(0, 8).map((s) => {
                          const name = s.startup_name || s.name || 'Unnamed Startup';
                          const sector = s.sector || s.industry || 'General';
                          const stage = s.stage || s.status || 'Active';
                          const progress = Math.max(
                            0,
                            Math.min(100, Number(s.milestone_progress ?? s.progress ?? 0))
                          );
                          const score = s.lead_score ?? s.score ?? null;
                          const mentorName = s.lead_mentor_name || s.mentor_name || 'Unassigned';

                          return (
                            <tr
                              key={s.id}
                              onClick={() => router.push(`/incubator/startups/${s.id}/preview`)}
                              className="hover:bg-slate-50/80 transition cursor-pointer"
                            >
                              <td className="py-3.5 px-5">
                                <div className="flex items-center gap-3 min-w-[180px]">
                                  <StartupLogo
                                    name={name}
                                    logoUrl={s.logo_url || undefined}
                                    className="w-8 h-8 rounded-lg text-[11px]"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 truncate">{name}</div>
                                    <div className="text-[11px] text-slate-400 truncate">
                                      {sector} • {stage}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${stageBadgeClass(
                                    stage
                                  )}`}
                                >
                                  {stage}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap font-medium text-slate-700 tabular-nums">
                                {formatMoney(s.funding_ask ?? s.funding_raised)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2.5 w-32">
                                  <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-teal-500 rounded-full"
                                      style={{ width: `${progress}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] font-medium text-slate-600 tabular-nums w-8 text-right">
                                    {progress}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {score !== null && !Number.isNaN(Number(score)) ? (
                                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold tabular-nums">
                                    Score {score}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                <div className="flex items-center gap-2 text-slate-700">
                                  <span className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 flex items-center justify-center shrink-0">
                                    {initialsOf(mentorName)}
                                  </span>
                                  <span className="truncate max-w-[140px]">{mentorName}</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* RIGHT RAIL: Demo Day Milestone + Featured Mentors + One-Pager Health */}
            <div className="xl:col-span-4 2xl:col-span-3 space-y-5">
              {/* Demo Day Milestone */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Calendar className="w-4 h-4 text-slate-500" />
                  <span>Demo Day Milestone</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {nextEvent?.title || nextEvent?.name || 'No Demo Day Scheduled'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {nextEvent
                      ? nextEvent.description || demoDayMeta.sub
                      : 'Create your upcoming Demo Day or showcase event to track investor RSVPs.'}
                  </p>
                </div>
                <Link
                  href="/incubator/events"
                  className="w-full h-9 rounded-xl bg-[#312e81] hover:bg-[#1e1b4b] text-white text-xs font-semibold flex items-center justify-center transition shadow-xs"
                >
                  {nextEvent ? 'Manage RSVP List' : 'Schedule Demo Day'}
                </Link>
              </div>

              {/* Featured Mentors */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-500" />
                    <span>Featured Mentors</span>
                  </h3>
                  <Link
                    href="/incubator/mentors"
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    View All ({mentorsTotal})
                  </Link>
                </div>

                {loading ? (
                  <div className="py-6 text-center text-xs text-slate-400">Loading mentors...</div>
                ) : mentors.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-500">
                    No mentors added yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mentors.slice(0, 3).map((m) => {
                      const mName =
                        m.full_name ||
                        m.name ||
                        m.user?.full_name ||
                        [m.user?.first_name, m.user?.last_name].filter(Boolean).join(' ') ||
                        'Mentor';
                      const exp = Array.isArray(m.expertise)
                        ? m.expertise[0]
                        : m.expertise || m.title || m.organization || 'Advisor';
                      const slots = Number(m.open_slots_this_week ?? 0);
                      const isAvail = m.is_available !== false && m.is_active !== false;
                      const badge = !isAvail
                        ? { text: 'Busy', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
                        : slots > 0 && slots <= 3
                          ? { text: `${slots} Slots Left`, cls: 'bg-amber-50 text-amber-700 border-amber-200' }
                          : { text: 'Available', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };

                      return (
                        <div key={m.id} className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {m.user?.profile_picture_url ? (
                              <img
                                src={m.user.profile_picture_url}
                                alt={mName}
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                                {initialsOf(mName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {mName}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">{exp}</div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${badge.cls}`}
                          >
                            {badge.text}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* One-Pager Health */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>One-Pager Health</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowOnePagerModal(true)}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>View all</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold text-slate-900 tabular-nums">
                      {loading ? '—' : `${onePagerHealth.upToDate}/${onePagerHealth.total} Up to date`}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold tabular-nums">
                      {onePagerHealth.pct}% Current
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {onePagerHealth.total === 0
                      ? 'Onboard startups to track investor one-pagers'
                      : onePagerHealth.due === 0
                        ? 'All cohort investor one-pagers verified'
                        : `${onePagerHealth.due} startup one-pager(s) due for update`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={sendingReminders}
                  onClick={handleSendReminders}
                  className="w-full h-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {sendingReminders ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <BellRing className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>Send reminders</span>
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Inline modal for full One-Pagers management */}
      {showOnePagerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Investor One-Pagers</h3>
              <button
                type="button"
                onClick={() => setShowOnePagerModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <OnePagersSection />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
