'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/frontend/context/AuthContext';
import { supabase } from '@/backend/lib/supabase';
import { useStartup } from '@/frontend/hooks/useStartup';
import { apiClient } from '@/services/apiClient';
import { StartupProfileMenu } from './StartupProfileMenu';
import { OverviewTab } from './OverviewTab';
import { PitchPrototypeTab } from './PitchPrototypeTab';
import { SoftwareHardwareTab } from './SoftwareHardwareTab';
import { ActivityLogTab } from './ActivityLogTab';
import { SurveysTab } from './SurveysTab';
import { PublishedPoliciesView } from '@/frontend/components/policies/PublishedPoliciesView';
import { StartupMousTab } from './StartupMousTab';
import { NotificationBell } from '@/frontend/components/notifications/NotificationBell';
import { CompetitiveAnalysisTab } from './CompetitiveAnalysisTab';
import { DashboardTab, StartupProfile } from './types';
import { StartupDetailModal } from './StartupDetailModal';
import StartupLogo from '@/frontend/components/ui/StartupLogo';
import {
  ShieldAlert,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Rocket,
  TrendingUp,
  FileText,
  Cpu,
  Code,
  Layers,
  MessageSquare,
  Share2,
  Download,
  MoreHorizontal,
  Pencil,
  Check,
  AlertCircle,
  ArrowLeftRight,
  ClipboardList,
  Target,
  Handshake,
  ExternalLink,
  Mail,
} from 'lucide-react';
import Link from 'next/link';
import Logo from '@/frontend/components/ui/Logo';

interface StartupDashboardProps {
  startupId?: string;
  initialStartup?: any;
  readOnly?: boolean;
  onEditAsIncubator?: () => void;
  onClose?: () => void;
  backUrl?: string;
  allowedSections?: string[];
}

export default function StartupDashboard({
  startupId,
  initialStartup,
  readOnly = false,
  onEditAsIncubator,
  onClose,
  backUrl = '/incubator/startups',
  allowedSections,
}: StartupDashboardProps = {}) {
  const router = useRouter();
  const { user, isLoading: authLoading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [isStartupModalOpen, setIsStartupModalOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<'more' | 'profile' | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [alignedDeals, setAlignedDeals] = useState<any[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showConfetti, setShowConfetti] = useState(false);

  // Track founder startups count for multi-startup switching
  const [startupsCount, setStartupsCount] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('founder_startups_count');
      if (stored) return parseInt(stored, 10) || 0;
    }
    return 0;
  });

  useEffect(() => {
    let isMounted = true;
    async function checkStartupsCount() {
      if (!user?.email) return;
      try {
        const res = await apiClient.get('/startups/my-startups');
        if (isMounted && res.data?.success && typeof res.data?.total === 'number') {
          setStartupsCount(res.data.total);
          localStorage.setItem('founder_startups_count', String(res.data.total));
          return;
        }
      } catch {
        // Fallback to cached count if API not reachable
      }
      if (isMounted && typeof window !== 'undefined') {
        const stored = localStorage.getItem('founder_startups_count');
        if (stored) {
          setStartupsCount(parseInt(stored, 10) || 0);
        }
      }
    }
    checkStartupsCount();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const hasMultipleStartups = startupsCount >= 2;

  // Single Source of Truth via SWR hook
  const {
    startup: rawStartup,
    isLoading: startupLoading,
    saveSuccess,
    saveError,
    updateStartup,
    error: fetchError,
    refresh,
  } = useStartup(startupId || 'me', {
    initialData: initialStartup,
    enabled: !allowedSections && Boolean(initialStartup || (!authLoading && user)),
  });

  useEffect(() => {
    const sid = rawStartup?.id;
    if (!sid || allowedSections) return;
    let active = true;
    async function loadAlignedDeals() {
      const { data } = await supabase
        .from('deals')
        .select(
          'id, status, nda_required, nda_doc_url, signed_doc_url, accepted_at, updated_at, created_at, investor_profiles(id, full_name, organization_name, investor_type, sectors, ticket_size_min, ticket_size_max)'
        )
        .eq('startup_id', sid)
        .in('status', ['in_talks', 'term_sheet', 'closed'])
        .order('accepted_at', { ascending: false, nullsFirst: false });

      if (!active || !data) return;
      setAlignedDeals(data);

      const now = Date.now();
      const unseenFresh = data.filter((d: any) => {
        const t = new Date(d.accepted_at || d.updated_at).getTime();
        if (Number.isNaN(t) || now - t >= 24 * 60 * 60 * 1000) return false;
        return typeof window !== 'undefined' && !localStorage.getItem(`startup_aligned_confetti_${d.id}`);
      });

      if (unseenFresh.length > 0 && typeof window !== 'undefined') {
        unseenFresh.forEach((d: any) => {
          localStorage.setItem(`startup_aligned_confetti_${d.id}`, '1');
        });
        setShowConfetti(true);
        setTimeout(() => {
          if (active) setShowConfetti(false);
        }, 2800);
      }
    }
    loadAlignedDeals();
    return () => {
      active = false;
    };
  }, [rawStartup?.id]);

  useEffect(() => {
    const clock = setInterval(() => setNowMs(Date.now()), 60000);
    const ticker = setInterval(() => setBannerIdx((i) => i + 1), 4000);
    return () => {
      clearInterval(clock);
      clearInterval(ticker);
    };
  }, []);

  // Redirect to login if unauthenticated on founder dashboard
  useEffect(() => {
    if (!authLoading && !user && !readOnly && !initialStartup) {
      router.replace('/login?redirect=/startup/dashboard');
    }
  }, [user, authLoading, readOnly, initialStartup, router]);

  const handleOpenProfileSection = (section: string = 'basic') => {
    if (readOnly) return;
    setIsStartupModalOpen(true);
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('edit-startup-section', { detail: section }));
    }, 120);
  };

  const handleStartupUpdate = async (updated: any) => {
    // If updated is already an existing saved startup from modal/drawer, don't re-PUT
    if (updated?.id && (updated?.updated_at || updated?.created_at)) {
      refresh();
      return;
    }
    try {
      await updateStartup(updated);
    } catch (err) {
      console.error('Failed to update startup:', err);
    }
  };

  const applications = rawStartup?.application ? [rawStartup.application] : [];

  const profile: StartupProfile | null = rawStartup
    ? {
        id: rawStartup.id,
        name: rawStartup.startup_name || rawStartup.name || 'Startup',
        batch: rawStartup.cohort || rawStartup.batch || 'Batch 2026',
        tagline:
          rawStartup.tagline ||
          rawStartup.description ||
          rawStartup.solution_description ||
          'Accelerated Startup',
        stage: rawStartup.stage || 'Not started',
        stageProgress:
          typeof rawStartup.stage_progress === 'number'
            ? rawStartup.stage_progress
            : (Array.isArray(rawStartup.milestones) && rawStartup.milestones.length > 0
                ? Math.round((rawStartup.milestones.filter((m: any) => m.completed).length / rawStartup.milestones.length) * 100)
                : null),
        track: rawStartup.track || null,
        incubatorName: rawStartup.organization?.name || 'Incubator Hub',
        logo_url: rawStartup.logo_url || null,
        logo_color: rawStartup.logo_color || null,
        initials: rawStartup.initials || null,
      }
    : null;

  const isLoading = authLoading || (startupLoading && !rawStartup);
  const hasAssignedDashboard =
    !isLoading &&
    rawStartup &&
    rawStartup.has_assigned_dashboard !== false &&
    fetchError?.response?.status !== 403;

  const handleExportReport = () => {
    if (profile) {
      alert(`Exporting official cohort progress report for ${profile.name}...`);
    }
  };

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard?.writeText(window.location.href);
      alert('Dashboard link copied to clipboard!');
    }
  };

  useEffect(() => {
    if (!activeDropdown) return;

    function handleClickOutside(event: MouseEvent) {
      if (activeDropdown === 'more') {
        if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
          setActiveDropdown(null);
        }
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActiveDropdown(null);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDropdown]);

  if (isLoading || authLoading) {
    return (
      <div className="min-h-[400px] w-full flex flex-col items-center justify-center gap-4 bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-slate-500">
          {readOnly ? 'Loading startup preview...' : 'Verifying assigned dashboard access...'}
        </p>
      </div>
    );
  }

  if (hasAssignedDashboard === false || !profile) {
    if (readOnly) {
      return (
        <div className="min-h-[400px] w-full flex flex-col justify-center items-center px-4 py-16 bg-[#F8FAFC]">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto text-slate-500">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Startup Not Found</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              This startup could not be found or does not belong to your incubator organization.
            </p>
            <div className="pt-2">
              <Link
                href={backUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Startups</span>
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center px-4 py-16 bg-[#F8FAFC]">
        <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200/80 shadow-sm p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900">No Dashboard Assigned</h2>
            <p className="text-slate-600 max-w-md mx-auto text-sm leading-relaxed">
              Your application has not yet been assigned a workspace dashboard by your incubator.
              Dashboard access is granted by your host incubator once your cohort application is admitted.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/programs/preincubator/status"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md transition-colors"
            >
              <span>View Application Status</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!readOnly && !rawStartup?.track) {
    return (
      <div className="min-h-screen w-full bg-[#F8FAFC] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-3xl space-y-8">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Choose your track</h1>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Select the primary engineering and product track for your startup. This tailors your workspace tools and pipeline.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Hardware */}
            <div
              onClick={() => handleStartupUpdate({ track: 'hardware' })}
              className="group bg-white rounded-2xl border border-slate-200 hover:border-blue-500 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Cpu className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Hardware</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Physical devices, IoT, robotics, electronics, lab equipment allocation, and fabrication pipelines.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="mt-6 w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-50 group-hover:bg-blue-600 text-slate-700 group-hover:text-white transition-colors"
              >
                Select Hardware
              </button>
            </div>

            {/* Software */}
            <div
              onClick={() => handleStartupUpdate({ track: 'software' })}
              className="group bg-white rounded-2xl border border-slate-200 hover:border-blue-500 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Code className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Software</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Web &amp; mobile apps, cloud infrastructure, AI models, SaaS platforms, and software architecture.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="mt-6 w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-50 group-hover:bg-blue-600 text-slate-700 group-hover:text-white transition-colors"
              >
                Select Software
              </button>
            </div>

            {/* Both */}
            <div
              onClick={() => handleStartupUpdate({ track: 'both' })}
              className="group bg-white rounded-2xl border border-slate-200 hover:border-blue-500 p-6 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Layers className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Both</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Full DeepTech integration combining proprietary hardware devices with cloud platforms and AI.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="mt-6 w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-50 group-hover:bg-blue-600 text-slate-700 group-hover:text-white transition-colors"
              >
                Select Both
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const milestonesList = Array.isArray(rawStartup?.milestones) ? rawStartup.milestones : [];
  const completedMilestones = milestonesList.filter((m: any) => m.completed).length;
  const totalMilestones = milestonesList.length;
  const milestoneBadgeText = totalMilestones > 0 ? `${completedMilestones}/${totalMilestones}` : '';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC]">
      {/* Slim banner at the top for read-only preview */}
      {readOnly && (
        <div className="bg-amber-50/90 border-b border-amber-200/80 px-6 py-2.5 flex items-center justify-between text-xs text-amber-900 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
            <span className="font-medium">
              Previewing <span className="font-semibold">{profile.name}</span> · read-only
            </span>
          </div>
          <div className="flex items-center gap-3">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="text-amber-800 hover:text-amber-950 font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            ) : (
              <Link
                href={backUrl}
                className="text-amber-800 hover:text-amber-950 font-medium hover:underline inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to profile</span>
              </Link>
            )}
            {onEditAsIncubator && (
              <button
                type="button"
                onClick={onEditAsIncubator}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit as incubator</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Single White Header with One Bottom Border */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Startup Name + Cohort & Track Badges */}
          <div className="flex items-center gap-3 min-w-0">
            {readOnly ? (
              <StartupLogo
                name={profile.name}
                logoUrl={profile.logo_url}
                logoColor={profile.logo_color}
                initials={profile.initials}
                className="w-9 h-9 rounded-xl text-xs font-semibold"
              />
            ) : (
              <Logo href="/" />
            )}
            <div className="h-5 w-px bg-slate-200 shrink-0" />
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight truncate max-w-[200px] sm:max-w-sm">
              {profile.name}
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0">
              <Rocket className="w-3 h-3 text-indigo-500" />
              <span>{profile.batch}</span>
            </span>
            <span className="hidden sm:inline-block text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
              {profile.track === 'both' ? 'DeepTech' : `${profile.track} Track`}
            </span>
            {hasMultipleStartups && !readOnly && (
              <Link
                href="/choose-startup"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-blue-600 hover:text-blue-700 bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/60 transition cursor-pointer shrink-0"
                title="Switch startup dashboard"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span className="hidden sm:inline">Switch startup</span>
                <span className="sm:hidden">Switch</span>
              </Link>
            )}
            {saveSuccess && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 animate-in fade-in duration-200 shrink-0">
                <Check className="w-3 h-3 text-emerald-600" />
                <span>Saved</span>
              </span>
            )}
            {saveError && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200/80 animate-in fade-in duration-200 shrink-0">
                <AlertCircle className="w-3 h-3 text-rose-600" />
                <span className="max-w-[140px] truncate">{saveError}</span>
              </span>
            )}
          </div>

          {/* Right: Export + Share + ⋯ Menu + Avatar (Hidden in readOnly mode) */}
          {!readOnly ? (
            <div className="flex items-center gap-2.5 shrink-0">
              {/* Export (secondary) */}
              <button
                type="button"
                onClick={handleExportReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition shadow-xs cursor-pointer"
                title="Export cohort progress report"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Export</span>
              </button>

              {/* Share (primary, or secondary on activity log tab) */}
              <button
                type="button"
                onClick={handleShare}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium text-sm transition shadow-xs cursor-pointer ${activeTab === 'activity'
                  ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                title="Share dashboard"
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">Share</span>
              </button>

              {/* ⋯ Menu */}
              <div className="relative" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => setActiveDropdown((prev) => (prev === 'more' ? null : 'more'))}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition shadow-xs cursor-pointer flex items-center justify-center"
                  title="More options"
                  aria-label="More options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {activeDropdown === 'more' && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDropdown(null);
                        setIsStartupModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 text-slate-500" />
                      <span>Startup Details</span>
                    </button>

                    {applications.length > 0 && (
                      <div className="border-t border-slate-100 mt-1 pt-1">
                        <div className="px-3.5 py-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
                          <span>Applied Incubators</span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                            {applications.length}
                          </span>
                        </div>
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                          {applications.map((app: any) => {
                            const incName =
                              app.incubator_name_text ||
                              app.organization?.name ||
                              app.form_data?.incubatorName ||
                              'Incubator';
                            const status = app.status || 'pending';
                            const isAccepted = status === 'accepted' || status === 'admitted';
                            const isRejected = status === 'rejected';

                            return (
                              <a
                                key={app.id}
                                href={`/programs/preincubator/status?id=${app.id}`}
                                onClick={() => setActiveDropdown(null)}
                                className="px-3.5 py-2 hover:bg-slate-50 transition flex items-center justify-between gap-2 group"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-slate-800 truncate group-hover:text-blue-600">
                                    {incName}
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-mono">
                                    Ref: {app.id.slice(0, 8)}...
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full capitalize ${isAccepted
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : isRejected
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}
                                >
                                  {status}
                                </span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Notification Bell & Avatar Menu */}
              <NotificationBell />
              <div className="pl-1 border-l border-slate-200">
                <StartupProfileMenu
                  user={user}
                  startup={rawStartup}
                  onStartupUpdate={handleStartupUpdate}
                  onOpenStartupModal={() => setIsStartupModalOpen(true)}
                  onLogout={() => (logout ? logout() : router.push('/login'))}
                  isOpen={activeDropdown === 'profile'}
                  onToggle={() => setActiveDropdown((prev) => (prev === 'profile' ? null : 'profile'))}
                  onClose={() => setActiveDropdown(null)}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                Read-only preview
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Tabs Directly Below, Left-Aligned & Sticky */}
      <nav className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-6 h-11 overflow-x-auto scrollbar-none">
          {(!allowedSections ||
            allowedSections.some((s) => ['overview', 'team', 'funding'].includes(s.toLowerCase()))) && (
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'overview'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Overview &amp; KPIs</span>
            {totalMilestones > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-xs font-semibold shrink-0 whitespace-nowrap ${activeTab === 'overview'
                  ? 'bg-blue-50 text-blue-700'
                  : 'bg-slate-100 text-slate-500'
                  }`}
              >
                {milestoneBadgeText}
              </span>
            )}
          </button>
          )}

          {(!allowedSections ||
            allowedSections.some((s) => ['business', 'documents'].includes(s.toLowerCase()))) && (
          <button
            type="button"
            onClick={() => setActiveTab('pitch')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'pitch'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <FileText className="w-4 h-4" />
            <span>Pitch &amp; Prototype</span>
          </button>
          )}

          {!allowedSections && (
          <>
          <button
            type="button"
            onClick={() => setActiveTab('tech')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'tech'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Cpu className="w-4 h-4" />
            <span>
              {profile?.track === 'software'
                ? 'Software'
                : profile?.track === 'hardware'
                ? 'Hardware'
                : 'Software and Hardware'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'activity'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Activity Log</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('surveys')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'surveys'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Surveys</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('policies')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'policies'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Policies</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mous')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'mous'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <FileText className="w-4 h-4" />
            <span>MOUs</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('competitive')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'competitive'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Target className="w-4 h-4" />
            <span>Competitive Analysis</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('investors')}
            className={`h-full inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${activeTab === 'investors'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <Handshake className="w-4 h-4" />
            <span>Investors</span>
            {alignedDeals.some((d) => {
              const t = new Date(d.accepted_at || d.updated_at).getTime();
              return nowMs - t < 24 * 60 * 60 * 1000;
            }) && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>
          </>
          )}
        </div>
      </nav>

      {/* Main Container Sharing Exact Same max-w-7xl mx-auto px-6 */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-6 space-y-6">
        {(() => {
          const freshDeals = alignedDeals
            .filter((d) => {
              const t = new Date(d.accepted_at || d.updated_at).getTime();
              return !Number.isNaN(t) && nowMs - t < 24 * 60 * 60 * 1000;
            })
            .sort(
              (a, b) =>
                new Date(b.accepted_at || b.updated_at).getTime() -
                new Date(a.accepted_at || a.updated_at).getTime()
            );
          if (freshDeals.length === 0) return null;
          const activeBanner = freshDeals[bannerIdx % freshDeals.length];
          const inv = activeBanner.investor_profiles || {};
          const alignedTime = new Date(activeBanner.accepted_at || activeBanner.updated_at).getTime();
          const hoursLeft = Math.max(
            1,
            Math.ceil((alignedTime + 24 * 60 * 60 * 1000 - nowMs) / (60 * 60 * 1000))
          );
          return (
            <div
              onClick={() => setActiveTab('investors')}
              className="rounded-xl bg-gradient-to-r from-emerald-50 via-blue-50 to-indigo-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 cursor-pointer shadow-2xs"
            >
              <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                🎉 <span className="font-bold">{inv.full_name || 'Investor'}</span> ·{' '}
                <span className="text-blue-700">{inv.organization_name || 'Firm'}</span> is now
                aligned with you
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-700 text-[11px] font-bold tabular-nums">
                  {hoursLeft}h left
                </span>
                {freshDeals.length > 1 && (
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {(bannerIdx % freshDeals.length) + 1}/{freshDeals.length}
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {showConfetti && (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none z-50 overflow-hidden"
          >
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                style={{
                  left: `${(i * 3.7) % 100}%`,
                  animationDelay: `${(i % 7) * 80}ms`,
                  backgroundColor: ['#2563eb', '#10b981', '#f59e0b', '#6366f1', '#ec4899'][i % 5],
                }}
                className="absolute top-0 w-2.5 h-2.5 rounded-xs animate-bounce opacity-90"
              />
            ))}
          </div>
        )}
        <div className="transition-all duration-200">
          {activeTab === 'overview' && (
            <OverviewTab
              startup={rawStartup}
              onNavigateTab={setActiveTab}
              onOpenProfile={(section) => handleOpenProfileSection(section || 'basic')}
              onStartupUpdate={handleStartupUpdate}
              readOnly={readOnly}
            />
          )}
          {activeTab === 'pitch' && (
            <PitchPrototypeTab
              startup={rawStartup}
              onOpenProfile={(section) => handleOpenProfileSection(section || 'documents')}
              readOnly={readOnly}
            />
          )}
          {activeTab === 'tech' && (
            <SoftwareHardwareTab
              track={profile.track}
              startup={rawStartup}
              onStartupUpdate={handleStartupUpdate}
              readOnly={readOnly}
            />
          )}
          {activeTab === 'activity' && <ActivityLogTab startup={rawStartup} readOnly={readOnly} />}
          {activeTab === 'surveys' && (
            <SurveysTab
              startupId={rawStartup?.id}
              readOnly={readOnly}
              hasBusinessPlan={Boolean(rawStartup?.business_plan_url)}
              complianceProfile={{
                business_plan_url: rawStartup?.business_plan_url,
                legally_registered: rawStartup?.legally_registered,
                registration_type: rawStartup?.registration_type,
                registration_certificate_url: rawStartup?.registration_certificate_url,
              }}
            />
          )}
          {activeTab === 'policies' && <PublishedPoliciesView readOnly={readOnly} />}
          {activeTab === 'mous' && <StartupMousTab startupId={rawStartup?.id} />}
          {activeTab === 'competitive' && (
            <CompetitiveAnalysisTab
              startup={rawStartup}
              readOnly={readOnly}
              isProfileModalOpen={isStartupModalOpen}
              onOpenProfile={(section) => handleOpenProfileSection(section || 'overview')}
              onStartupUpdate={handleStartupUpdate}
            />
          )}
          {activeTab === 'investors' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Aligned Investors</h2>
                <p className="text-xs text-slate-500">
                  Investors currently aligned with your startup across deal stages.
                </p>
              </div>
              {alignedDeals.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
                  No aligned investors yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {alignedDeals.map((deal) => {
                    const inv = deal.investor_profiles || {};
                    const initials = (inv.full_name || 'IN')
                      .split(' ')
                      .map((w: string) => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    const stagesList = ['Aligned', 'In Talks', 'Term Sheet', 'Closed'];
                    const activeStep =
                      deal.status === 'closed'
                        ? 3
                        : deal.status === 'term_sheet'
                          ? 2
                          : 1;
                    const docPath = deal.signed_doc_url || deal.nda_doc_url;
                    const orgEmail = rawStartup?.organization?.founder_email || '';

                    return (
                      <div
                        key={deal.id}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4 text-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 truncate">
                                {inv.full_name || 'Investor'}
                              </h3>
                              <p className="text-slate-500 truncate">
                                {inv.organization_name || 'Independent'}
                              </p>
                            </div>
                          </div>
                          {inv.investor_type && (
                            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[11px] shrink-0">
                              {inv.investor_type}
                            </span>
                          )}
                        </div>

                        {Array.isArray(inv.sectors) && inv.sectors.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {inv.sectors.slice(0, 4).map((sec: string) => (
                              <span
                                key={sec}
                                className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[11px]"
                              >
                                {sec}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 text-[11px] bg-slate-50 rounded-xl p-3 border border-slate-100">
                          <div>
                            <span className="text-slate-400 block">Ticket Range</span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {inv.ticket_size_min || inv.ticket_size_max
                                ? `$${Number(inv.ticket_size_min || 0).toLocaleString()} – $${Number(
                                    inv.ticket_size_max || 0
                                  ).toLocaleString()}`
                                : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Date Aligned</span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {new Date(deal.accepted_at || deal.updated_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        {/* Stage Tracker */}
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {stagesList.map((stLabel, idx) => (
                            <div key={stLabel} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  idx <= activeStep ? 'bg-emerald-500' : 'bg-slate-200'
                                }`}
                              />
                              <p
                                className={`text-[10px] font-semibold text-center truncate ${
                                  idx <= activeStep ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {stLabel}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                          {docPath && (
                            <button
                              type="button"
                              onClick={async () => {
                                const { data } = await supabase.storage
                                  .from('deal-docs')
                                  .createSignedUrl(docPath, 3600);
                                if (data?.signedUrl) {
                                  window.open(data.signedUrl, '_blank', 'noreferrer');
                                }
                              }}
                              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                              <span>View NDA/MOU</span>
                            </button>
                          )}
                          <a
                            href={orgEmail ? `mailto:${orgEmail}?subject=Investor%20Alignment` : '#'}
                            onClick={(e) => {
                              if (!orgEmail) {
                                e.preventDefault();
                                setActiveTab('activity');
                              }
                            }}
                            className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Contact incubator</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Large Near-Full-Screen Startup Detail Modal - only when NOT readOnly */}
      {!readOnly && (
        <StartupDetailModal
          isOpen={isStartupModalOpen}
          onClose={() => setIsStartupModalOpen(false)}
          startup={rawStartup}
          organization={rawStartup?.organization}
          onStartupUpdate={handleStartupUpdate}
        />
      )}
    </div>
  );
}
