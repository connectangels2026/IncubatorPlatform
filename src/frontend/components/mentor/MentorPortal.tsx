'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MentorStartupDrawer } from './MentorStartupDrawer';
import { SessionReportModal } from './SessionReportModal';
import {
  Activity,
  Bell,
  Building2,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  TrendingUp,
  User,
  Video,
  X,
} from 'lucide-react';
import { Sidebar, NavItem } from '@/frontend/components/layouts/Sidebar';
import MentorPoliciesView from '@/frontend/components/mentor/MentorPoliciesView';
import { useAuth } from '@/frontend/context/AuthContext';
import { supabase } from '@/backend/lib/supabase';
import { apiClient } from '@/services/apiClient';
import {
  ALL_DAYS,
  AvailabilityOverride,
  DEFAULT_TIMEZONE,
  DayKey,
  WeeklyRanges,
  computeHoursSummary,
  generateSlotsForDate,
  getCurrentMonthDates,
  getCurrentWeekDates,
  validateDayRanges,
} from '@/shared/mentorAvailability';



export type MentorRouteKey =
  | 'dashboard'
  | 'sessions'
  | 'startups'
  | 'availability'
  | 'feedback'
  | 'policies'
  | 'profile';

interface MentorPortalProps {
  initialRoute?: MentorRouteKey;
}

const EMPTY_GRID: Record<string, string[]> = {};

const TIME_SLOTS = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

function StatusChip({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  let classes = 'bg-slate-100 text-slate-700 border-slate-200';
  if (s === 'pending' || s === 'under review') {
    classes = 'bg-amber-50 text-amber-700 border-amber-200';
  } else if (s === 'active' || s === 'done' || s === 'confirmed' || s === 'completed') {
    classes = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (s === 'declined' || s === 'cancelled') {
    classes = 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${classes}`}>
      {status}
    </span>
  );
}

function AvatarBadge({ name, src, size = 'md' }: { name: string; src?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'w-7 h-7 text-[11px]' : size === 'lg' ? 'w-14 h-14 text-base' : 'w-9 h-9 text-xs';
  if (src) {
    return <img src={src} alt={name} className={`${dims} rounded-lg object-cover border border-slate-200 shrink-0`} />;
  }
  const initials = (name || 'M')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  return (
    <div className={`${dims} rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB] font-bold flex items-center justify-center shrink-0`}>
      {initials}
    </div>
  );
}

export default function MentorPortal({ initialRoute }: MentorPortalProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user: authUser, isLoading: authLoading, logout } = useAuth();

  const currentRoute: MentorRouteKey = useMemo(() => {
    if (initialRoute) return initialRoute;
    if (pathname?.includes('/mentor/sessions')) return 'sessions';
    if (pathname?.includes('/mentor/startups')) return 'startups';
    if (pathname?.includes('/mentor/availability')) return 'availability';
    if (pathname?.includes('/mentor/feedback')) return 'feedback';
    if (pathname?.includes('/mentor/policies')) return 'policies';
    if (pathname?.includes('/mentor/profile')) return 'profile';
    return 'dashboard';
  }, [initialRoute, pathname]);

  const [loading, setLoading] = useState(true);
  const [hasMentorProfile, setHasMentorProfile] = useState(true);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [mentorData, setMentorData] = useState<any>(null);
  const [stats, setStats] = useState({
    totalAssignedStartups: 0,
    activeStartups: 0,
    upcomingSessions: 0,
    pendingFeedback: 0,
    completedSessions: 0,
    tasksAwaitingReview: 0,
    sessionsThisMonth: 0,
    hoursUsedThisMonth: 0,
    sessionsThisWeek: 0,
    hoursUsedThisWeek: 0,
    upcoming7Days: 0,
    avgRating: 0,
    ratingCount: 0,
    ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>,
    ratingTrend: [] as number[],
  });
  const [sessions, setSessions] = useState<any[]>([]);
  const [startups, setStartups] = useState<any[]>([]);
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [actionQueue, setActionQueue] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Shared Schedule Modal state
  const [scheduleModalStartup, setScheduleModalStartup] = useState<any | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    startup_id: '',
    session_title: '',
    scheduled_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    start_time: '10:00',
    meeting_link: '',
    agenda: '',
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user && !authUser && !authLoading) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname || '/mentor/dashboard')}`);
        return;
      }

      const res = await apiClient.get('/mentor/dashboard');
      const data = res.data;
      setUserInfo(data.user || null);

      if (!data.hasMentorProfile) {
        setHasMentorProfile(false);
        setLoading(false);
        return;
      }

      setHasMentorProfile(true);
      setMentorData(data.mentor);
      setStats(data.stats);
      setSessions(data.sessions || []);
      setStartups(data.startups || []);
      setFeedbackList(data.feedbackList || []);
      setActionQueue(data.actionQueue || []);
      setRecentActivities(data.recentActivities || []);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname || '/mentor/dashboard')}`);
        return;
      }
      console.error('Failed to load mentor dashboard:', err);
      showToast('Failed to load mentor portal data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [authLoading, authUser, pathname, router, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadDashboard();
    }
  }, [authLoading, loadDashboard]);

  // Realtime sync on mentorship_sessions & startup_mentors for live action queue & schedule updates
  useEffect(() => {
    if (!mentorData?.id) return;
    const channel = supabase
      .channel(`mentor-portal-realtime-${mentorData.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mentorship_sessions', filter: `mentor_id=eq.${mentorData.id}` },
        () => loadDashboard()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'startup_mentors', filter: `mentor_id=eq.${mentorData.id}` },
        () => loadDashboard()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [mentorData?.id, loadDashboard]);

  // Cmd+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const mutateMentor = async (payload: Record<string, any>, successMsg?: string) => {
    try {
      const res = await apiClient.patch('/mentor/dashboard', payload);
      if (successMsg) showToast(successMsg);
      return res.data;
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Action failed. Please try again.', 'error');
      throw err;
    }
  };

  const handleToggleAvailable = async () => {
    if (!mentorData) return;
    const nextVal = !mentorData.is_available;
    setMentorData((prev: any) => ({ ...prev, is_available: nextVal }));
    try {
      await mutateMentor(
        { action: 'toggle_availability', is_available: nextVal },
        nextVal ? 'Now accepting new startups' : 'Paused new startup assignments'
      );
    } catch {
      setMentorData((prev: any) => ({ ...prev, is_available: !nextVal }));
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStartupId = scheduleForm.startup_id || startups[0]?.id;
    if (!targetStartupId || !scheduleForm.scheduled_date || !scheduleForm.start_time) {
      showToast('Please select a startup, date, and time.', 'error');
      return;
    }
    setSavingSchedule(true);
    try {
      await mutateMentor(
        {
          action: 'create_session',
          ...scheduleForm,
          startup_id: targetStartupId,
        },
        'Session scheduled successfully'
      );
      setScheduleModalStartup(null);
      await loadDashboard();
    } finally {
      setSavingSchedule(false);
    }
  };

  const pendingSessionCount = useMemo(
    () => sessions.filter((s) => s.status === 'Pending').length,
    [sessions]
  );
  const feedbackDueCount = useMemo(
    () => actionQueue.filter((q) => q.type === 'feedback_due').length,
    [actionQueue]
  );

  const navItems: NavItem[] = useMemo(
    () => [
      { label: 'Dashboard', href: '/mentor/dashboard', icon: LayoutDashboard },
      { label: 'Sessions', href: '/mentor/sessions', icon: CalendarIcon, count: pendingSessionCount || undefined },
      { label: 'Startup Management', href: '/mentor/startups', icon: Building2 },
      { label: 'Availability', href: '/mentor/availability', icon: Clock },
      { label: 'Feedback', href: '/mentor/feedback', icon: MessageSquare, count: feedbackDueCount || undefined },
      { label: 'Policies', href: '/mentor/policies', icon: ShieldCheck },
      { label: 'Profile', href: '/mentor/profile', icon: User },
    ],
    [pendingSessionCount, feedbackDueCount]
  );

  const searchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return {
      startups: startups.filter((s) => !q || s.name.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q)),
      sessions: sessions.filter((s) => !q || s.title.toLowerCase().includes(q) || s.startupName.toLowerCase().includes(q)),
    };
  }, [globalSearchQuery, startups, sessions]);

  if (!loading && !hasMentorProfile) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-[#2563EB] flex items-center justify-center mx-auto">
            <User className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#1A2151]">Complete your mentor application</h1>
          <p className="text-sm text-slate-600">
            Submit your background, domains of expertise, and target incubator to unlock the Mentor Portal.
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/mentor/application-form"
              className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              Go to Mentor Application
            </Link>
            <button
              onClick={() => logout()}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 antialiased flex">
      {/* Shared Website Sidebar */}
      <Sidebar
        items={navItems}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onLogout={() => logout()}
      />

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 flex items-center justify-around h-14 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${isActive ? 'text-[#2563EB]' : 'text-slate-500'
                }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5">{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
      </nav>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen pb-16 md:pb-0">
        {/* Top Bar */}
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center text-xs md:text-sm text-slate-500 space-x-2 truncate">
              <Link href="/mentor/dashboard" className="hover:text-slate-800">
                Mentor portal
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="capitalize font-semibold text-[#1A2151]">
                {currentRoute === 'startups' ? 'Startup Management' : currentRoute}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200/80 text-slate-500 text-xs md:text-sm px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-slate-400" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="hidden sm:inline-block bg-white text-slate-600 border border-slate-300 rounded px-1.5 py-0.5 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setUserMenuOpen(false);
                }}
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors relative cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {actionQueue.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#2563EB] rounded-full" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50 text-xs">
                  <div className="px-4 py-2 border-b border-slate-100 font-semibold text-slate-900 flex justify-between">
                    <span>Notifications ({actionQueue.length})</span>
                    {actionQueue.some((q) => q.notificationId) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await mutateMentor({ action: 'dismiss_notification' });
                          setActionQueue((prev) => prev.filter((q) => !q.notificationId));
                        }}
                        className="text-[#2563EB] text-[11px] font-medium hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {actionQueue.length === 0 ? (
                      <p className="p-4 text-slate-400 text-center">No unread notifications.</p>
                    ) : (
                      actionQueue.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={async () => {
                            setNotificationsOpen(false);
                            if (item.notificationId) {
                              mutateMentor({ action: 'dismiss_notification', notification_id: item.notificationId }).catch(() => { });
                              setActionQueue((prev) => prev.filter((q) => q.id !== item.id));
                            }
                            if (item.href) router.push(item.href);
                          }}
                          className="w-full text-left p-3 hover:bg-slate-50 transition-colors cursor-pointer block"
                        >
                          <p className="font-medium text-slate-900">{item.title}</p>
                          <p className="text-slate-500 mt-0.5">{item.subtitle}</p>
                          <span className="text-[10px] text-slate-400 mt-1 inline-block">{item.date}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Avatar Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                className="flex items-center space-x-2 p-1 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <AvatarBadge name={userInfo?.fullName || 'Mentor'} src={userInfo?.avatar} size="sm" />
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50 text-xs">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="font-semibold text-slate-900 truncate">{userInfo?.fullName || 'Mentor'}</p>
                    <p className="text-slate-500 text-[11px] truncate">{userInfo?.email || ''}</p>
                  </div>
                  <Link
                    href="/mentor/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 flex items-center space-x-2"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>View profile</span>
                  </Link>
                  <Link
                    href="/mentor/availability"
                    onClick={() => setUserMenuOpen(false)}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-700 flex items-center space-x-2"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Availability settings</span>
                  </Link>
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => logout()}
                      className="w-full text-left px-4 py-2 hover:bg-rose-50 text-rose-600 flex items-center space-x-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Toast feedback */}
        {toast && (
          <div className="fixed bottom-20 md:bottom-6 right-6 z-50">
            <div
              className={`px-4 py-2.5 rounded-xl border shadow-lg text-xs font-medium flex items-center gap-2 ${toast.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-white border-emerald-200 text-slate-800'
                }`}
            >
              <CheckCircle2 className={`w-4 h-4 ${toast.type === 'error' ? 'text-rose-600' : 'text-emerald-600'}`} />
              <span>{toast.text}</span>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full px-4 md:px-6 lg:px-8 py-6">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="h-8 bg-slate-200 rounded-lg w-48" />
                <div className="h-9 bg-slate-200 rounded-lg w-64" />
              </div>
              <div className="h-12 bg-white border border-slate-200 rounded-xl" />
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl p-4" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="h-56 bg-white border border-slate-200 rounded-xl" />
                  <div className="h-48 bg-white border border-slate-200 rounded-xl" />
                </div>
                <div className="space-y-6">
                  <div className="h-52 bg-white border border-slate-200 rounded-xl" />
                  <div className="h-44 bg-white border border-slate-200 rounded-xl" />
                </div>
              </div>
            </div>
          ) : (
            <>
              {currentRoute === 'dashboard' && (
                <DashboardView
                  mentorData={mentorData}
                  stats={stats}
                  actionQueue={actionQueue}
                  sessions={sessions}
                  startups={startups}
                  recentActivities={recentActivities}
                  onToggleAvailable={handleToggleAvailable}
                  onMutate={mutateMentor}
                  onRefresh={loadDashboard}
                />
              )}
              {currentRoute === 'sessions' && (
                <SessionsView
                  sessions={sessions}
                  startups={startups}
                  onOpenSchedule={() => {
                    setScheduleForm((prev) => ({
                      ...prev,
                      startup_id: startups[0]?.id || '',
                      meeting_link: mentorData?.calendar_url || '',
                    }));
                    setScheduleModalStartup(startups[0] || { name: 'Startup' });
                  }}
                  onMutate={mutateMentor}
                  onRefresh={loadDashboard}
                />
              )}
              {currentRoute === 'startups' && (
                <StartupsView
                  startups={startups}
                  sessions={sessions}
                  onScheduleWithStartup={(st: any) => {
                    setScheduleForm((prev) => ({
                      ...prev,
                      startup_id: st.id,
                      meeting_link: mentorData?.calendar_url || '',
                    }));
                    setScheduleModalStartup(st);
                  }}
                />
              )}
              {currentRoute === 'availability' && (
                <AvailabilityView
                  mentorData={mentorData}
                  userInfo={userInfo}
                  sessions={sessions}
                  sessionsCount={stats.sessionsThisWeek}
                  hoursUsed={stats.hoursUsedThisWeek}
                  onToggleAvailable={handleToggleAvailable}
                  onMutate={mutateMentor}
                  onRefresh={loadDashboard}
                  onToast={showToast}
                />
              )}
              {currentRoute === 'feedback' && (
                <FeedbackView
                  sessions={sessions}
                  feedbackList={feedbackList}
                  avgRating={stats.avgRating}
                  ratingDistribution={stats.ratingDistribution}
                  onMutate={mutateMentor}
                  onRefresh={loadDashboard}
                />
              )}
              {currentRoute === 'policies' && <MentorPoliciesView />}
              {currentRoute === 'profile' && (
                <ProfileView
                  userInfo={userInfo}
                  mentorData={mentorData}
                  stats={stats}
                  feedbackList={feedbackList}
                  onMutate={mutateMentor}
                  onRefresh={loadDashboard}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Search Modal (Cmd+K) */}
      {searchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-20 px-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-xl w-full overflow-hidden">
            <div className="p-3 border-b border-slate-200 flex items-center space-x-2">
              <Search className="w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search startups, sessions, pages..."
                className="w-full bg-transparent text-slate-900 text-sm focus:outline-hidden"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto space-y-3 text-xs">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Startups ({searchResults.startups.length})
                </p>
                {searchResults.startups.length === 0 ? (
                  <p className="text-slate-400 px-2 py-1">No matching startups</p>
                ) : (
                  searchResults.startups.slice(0, 5).map((st) => (
                    <Link
                      key={st.id}
                      href="/mentor/startups"
                      onClick={() => setSearchModalOpen(false)}
                      className="p-2 hover:bg-slate-50 rounded-lg flex items-center space-x-3"
                    >
                      <AvatarBadge name={st.name} src={st.logo} size="sm" />
                      <div>
                        <p className="font-medium text-slate-900">{st.name}</p>
                        <p className="text-slate-500 text-[11px]">{st.sector} · {st.stage}</p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
              <div className="border-t border-slate-100 pt-2">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Quick Navigation
                </p>
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSearchModalOpen(false)}
                    className="block p-2 hover:bg-blue-50 hover:text-[#2563EB] rounded-lg font-medium text-slate-700"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shared Schedule Session Modal */}
      {scheduleModalStartup && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSession}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1A2151]">Schedule Mentorship Session</h3>
              <button
                type="button"
                onClick={() => setScheduleModalStartup(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Startup</label>
                <select
                  value={scheduleForm.startup_id}
                  onChange={(e) => setScheduleForm((p) => ({ ...p, startup_id: e.target.value }))}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                  required
                >
                  {startups.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Session Topic Title</label>
                <input
                  type="text"
                  required
                  value={scheduleForm.session_title}
                  onChange={(e) => setScheduleForm((p) => ({ ...p, session_title: e.target.value }))}
                  placeholder="e.g. GTM Strategy & Pricing Review"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.scheduled_date}
                    onChange={(e) => setScheduleForm((p) => ({ ...p, scheduled_date: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={scheduleForm.start_time}
                    onChange={(e) => setScheduleForm((p) => ({ ...p, start_time: e.target.value }))}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Meeting Link</label>
                <input
                  type="url"
                  value={scheduleForm.meeting_link}
                  onChange={(e) => setScheduleForm((p) => ({ ...p, meeting_link: e.target.value }))}
                  placeholder="https://meet.google.com/..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Agenda</label>
                <textarea
                  rows={2}
                  value={scheduleForm.agenda}
                  onChange={(e) => setScheduleForm((p) => ({ ...p, agenda: e.target.value }))}
                  placeholder="Key topics to cover..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleModalStartup(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSchedule || startups.length === 0}
                className="px-4 py-2 text-xs bg-[#2563EB] text-white rounded-lg hover:bg-blue-700 font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingSchedule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send Invite</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   PAGE 1: /mentor/dashboard
   ========================================================================== */
function DashboardView({
  mentorData,
  stats,
  actionQueue,
  sessions,
  startups,
  recentActivities = [],
  onToggleAvailable,
  onMutate,
  onRefresh,
}: any) {
  const router = useRouter();
  const [meetingLinkSessionId, setMeetingLinkSessionId] = useState<string | null>(null);
  const [meetingLinkInput, setMeetingLinkInput] = useState('');
  const [declineTarget, setDeclineTarget] = useState<any | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [submittingActionId, setSubmittingActionId] = useState<string | null>(null);

  const completeness = mentorData?.completeness ?? 0;
  const upcomingSessions = sessions.filter((s: any) => s.status === 'Confirmed' || s.status === 'Pending');
  const nextSession = upcomingSessions[0];
  const weeklyGrid = mentorData?.availability_json?.weekly_grid || EMPTY_GRID;

  const statCards = [
    {
      label: 'Total Assigned Startups',
      value: stats.totalAssignedStartups ?? startups.length,
      icon: Building2,
      tone: 'bg-blue-50 text-[#2563EB]',
    },
    {
      label: 'Active Startups',
      value: stats.activeStartups ?? startups.length,
      icon: TrendingUp,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Upcoming Sessions',
      value: stats.upcomingSessions ?? upcomingSessions.length,
      icon: CalendarIcon,
      tone: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Pending Feedback',
      value: stats.pendingFeedback ?? 0,
      icon: MessageSquare,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Completed Sessions',
      value: stats.completedSessions ?? 0,
      icon: CheckCircle2,
      tone: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Tasks Awaiting Review',
      value: stats.tasksAwaitingReview ?? 0,
      icon: ClipboardCheck,
      tone: 'bg-rose-50 text-rose-600',
    },
  ];

  const recentAssignedStartups = useMemo(() => {
    return [...startups]
      .sort((a: any, b: any) => {
        const ta = a.assignedAt ? new Date(a.assignedAt).getTime() : 0;
        const tb = b.assignedAt ? new Date(b.assignedAt).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 5);
  }, [startups]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-semibold text-[#1A2151]">Dashboard</h1>
            <span
              title={`${stats.ratingCount || 0} feedback responses`}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span>{stats.avgRating > 0 ? `${stats.avgRating} avg` : 'No ratings'}</span>
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {actionQueue.length} pending {actionQueue.length === 1 ? 'action' : 'actions'} ·{' '}
            {nextSession ? `next session ${nextSession.date} at ${nextSession.startTime}` : 'no upcoming session'}
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3 py-1.5 shadow-2xs">
            <span className="text-xs font-medium text-slate-700 mr-2.5">Accepting startups</span>
            <button
              type="button"
              onClick={onToggleAvailable}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${mentorData?.is_available ? 'bg-[#2563EB]' : 'bg-slate-300'
                }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${mentorData?.is_available ? 'translate-x-4' : 'translate-x-0'
                  }`}
              />
            </button>
          </div>

          <Link
            href="/mentor/availability"
            className="bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-2xs flex items-center space-x-1.5"
          >
            <Clock className="w-4 h-4" />
            <span>Edit availability</span>
          </Link>
        </div>
      </div>

      {/* Compact Profile Completion Banner */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${mentorData?.is_active
                ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
          >
            <Info className="w-3.5 h-3.5" />
          </div>
          <p className="text-xs font-medium text-slate-700 truncate">
            {mentorData?.is_active
              ? `Active mentor at ${mentorData?.organization?.name || 'Incubator'}`
              : `Under review by ${mentorData?.organization?.name || 'your incubator'}`}{' '}
            · Profile {completeness}% complete
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 sm:w-48">
          <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-[#2563EB] h-full rounded-full transition-all" style={{ width: `${completeness}%` }} />
          </div>
          <span className="text-[11px] font-semibold text-slate-700 tabular-nums">{completeness}%</span>
          <Link href="/mentor/profile" className="text-[11px] font-medium text-[#2563EB] hover:underline">
            Update
          </Link>
        </div>
      </div>

      {/* 6 Stat Cards (1 row on lg, 3x2 on tablet, 1-col on mobile) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${c.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-2xl font-bold text-[#1A2151] tabular-nums">{c.value}</span>
              </div>
              <p className="text-xs font-medium text-slate-500 mt-3 leading-snug">{c.label}</p>
            </div>
          );
        })}
      </div>

      {/* Two-column layout: Main 2/3 + Side 1/3 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Upcoming Mentoring Sessions (next 5) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#1A2151]">Upcoming mentoring sessions</h2>
              <Link
                href="/mentor/sessions"
                className="text-xs text-[#2563EB] font-medium hover:underline flex items-center space-x-1"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {upcomingSessions.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                No upcoming mentoring sessions scheduled yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingSessions.slice(0, 5).map((session: any) => {
                  const diffMs = session.timestamp - Date.now();
                  const durationMs = (Number(session.durationMinutes) || 60) * 60000;
                  const canJoin = Boolean(session.meetingLink) && diffMs <= 10 * 60000 && diffMs >= -durationMs;
                  return (
                    <div
                      key={session.id}
                      className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-200 hover:bg-slate-50/50 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge name={session.startupName} src={session.startupLogo} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{session.startupName}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {session.date} · {session.time || session.startTime} · {session.title}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                        {canJoin ? (
                          <a
                            href={session.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Join</span>
                          </a>
                        ) : (
                          <Link
                            href="/mentor/sessions"
                            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-500" />
                            <span>View</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Requests Requiring Mentor Action */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#1A2151]">Pending requests</h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB]">
                {actionQueue.length} pending
              </span>
            </div>

            {actionQueue.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">All caught up!</p>
                <p className="text-xs text-slate-500">No pending requests requiring your action.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {actionQueue.map((item: any) => {
                  const busy = submittingActionId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 truncate">{item.title}</span>
                          <span className="text-[11px] text-slate-400 shrink-0">· {item.date}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.type === 'allocation' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setSubmittingActionId(item.id);
                                await onMutate(
                                  { action: 'decide_allocation', allocation_id: item.allocationId, decision: 'active' },
                                  'Startup allocation accepted'
                                );
                                await onRefresh();
                                setSubmittingActionId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setDeclineReason('');
                                setDeclineTarget(item);
                              }}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}

                        {item.type === 'session_confirm' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setSubmittingActionId(item.id);
                                await onMutate(
                                  { action: 'update_session', session_id: item.sessionId, status: 'confirmed' },
                                  'Session accepted'
                                );
                                await onRefresh();
                                setSubmittingActionId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setSubmittingActionId(item.id);
                                await onMutate(
                                  { action: 'update_session', session_id: item.sessionId, status: 'declined' },
                                  'Session declined'
                                );
                                await onRefresh();
                                setSubmittingActionId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                            >
                              Decline
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMeetingLinkSessionId(item.sessionId);
                                setMeetingLinkInput(mentorData?.calendar_url || 'https://meet.google.com/');
                              }}
                              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Review
                            </button>
                          </>
                        )}

                        {item.type === 'feedback_due' && (
                          <button
                            type="button"
                            onClick={() => router.push('/mentor/feedback')}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer"
                          >
                            Review
                          </button>
                        )}

                        {item.type === 'notification' && (
                          <>
                            <Link
                              href={item.href || '/mentor/dashboard'}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2563EB] text-white hover:bg-blue-700"
                            >
                              Review
                            </Link>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setSubmittingActionId(item.id);
                                await onMutate({ action: 'dismiss_notification', notification_id: item.notificationId });
                                await onRefresh();
                                setSubmittingActionId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Founder Activities */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#1A2151] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#2563EB]" />
                <span>Recent founder activities</span>
              </h2>
            </div>

            {recentActivities.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                No recent founder activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentActivities.map((act: any) => (
                  <div key={act.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{act.startupName}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{act.action}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">{act.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Side 1/3 */}
        <div className="space-y-6">
          {/* Startup Progress Overview */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Startup Progress Overview</h3>
              <Link href="/mentor/startups" className="text-[11px] text-[#2563EB] font-medium hover:underline">
                Details
              </Link>
            </div>
            {startups.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No assigned startups yet.</p>
            ) : (
              <div className="space-y-3">
                {startups.slice(0, 5).map((st: any) => {
                  const pct = typeof st.progress === 'number' ? st.progress : 40;
                  return (
                    <div key={st.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 truncate">{st.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 shrink-0">
                          {st.stage}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500 tabular-nums w-7 text-right">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recently Assigned Startups (last 5) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Recently Assigned Startups</h3>
              <Link href="/mentor/startups" className="text-[11px] text-[#2563EB] font-medium hover:underline">
                View all
              </Link>
            </div>
            <div className="space-y-1.5">
              {recentAssignedStartups.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No startups assigned yet.</p>
              ) : (
                recentAssignedStartups.map((st: any) => (
                  <Link
                    key={st.id}
                    href="/mentor/startups"
                    className="p-2 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <AvatarBadge name={st.name} src={st.logo} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{st.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{st.sector} · {st.stage}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Availability Overview (keep existing) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Availability Overview</h3>
              <Link href="/mentor/availability" className="text-[11px] text-[#2563EB] font-medium hover:underline">
                Edit grid
              </Link>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {DAYS.map((day) => {
                const count = (weeklyGrid[day] || []).length;
                return (
                  <Link key={day} href="/mentor/availability" className="space-y-1">
                    <span className="text-[10px] font-medium text-slate-500">{day}</span>
                    <div
                      className={`h-12 rounded-md border flex items-center justify-center text-[10px] font-semibold transition-colors ${count > 0
                          ? 'bg-blue-50 border-blue-200 text-[#2563EB] hover:bg-blue-100'
                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                        }`}
                    >
                      {count > 0 ? `${count} slots` : 'Off'}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Decline Allocation Modal */}
      {declineTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="font-semibold text-slate-900">Decline Allocation Request</h3>
            <p className="text-xs text-slate-500">
              Please share a brief reason for declining {declineTarget.startupName || 'this startup'}.
            </p>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g. Capacity full this month or outside sector focus..."
              className="w-full p-2.5 text-sm border border-slate-200 rounded-lg resize-none"
            />
            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!declineReason.trim()}
                onClick={async () => {
                  await onMutate(
                    {
                      action: 'decide_allocation',
                      allocation_id: declineTarget.allocationId,
                      decision: 'declined',
                      decline_reason: declineReason.trim(),
                    },
                    'Allocation declined'
                  );
                  setDeclineTarget(null);
                  await onRefresh();
                }}
                className="px-4 py-1.5 text-xs bg-rose-600 text-white rounded-lg hover:bg-rose-700 font-medium disabled:opacity-50 cursor-pointer"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set Meeting Link Modal */}
      {meetingLinkSessionId && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="font-semibold text-slate-900">Set Meeting Link</h3>
            <p className="text-xs text-slate-500">
              Provide or update the virtual video call link before confirming the session.
            </p>
            <input
              type="url"
              value={meetingLinkInput}
              onChange={(e) => setMeetingLinkInput(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#2563EB]"
            />
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setMeetingLinkSessionId(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onMutate(
                    {
                      action: 'update_session',
                      session_id: meetingLinkSessionId,
                      meeting_link: meetingLinkInput,
                      status: 'confirmed',
                    },
                    'Meeting link saved & session confirmed'
                  );
                  setMeetingLinkSessionId(null);
                  await onRefresh();
                }}
                className="px-3 py-1.5 text-xs bg-[#2563EB] text-white rounded-lg hover:bg-blue-700"
              >
                Save &amp; Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   PAGE 2: /mentor/sessions
   ========================================================================== */
const DEMO_SESSION_REPORTS = [
  {
    id: 'demo-rep-1',
    session_id: 'demo-s1',
    startup_id: 'demo-eduspark',
    startup_name: 'EduSpark',
    session_date: '2026-12-09',
    discussion_topics: '[DEMO] Customer discovery findings and Grade 8 Math MVP scope.',
    key_challenges: 'Retention drop-off after day 3 in early student prototypes.',
    advice_provided: 'Focus on 5-minute adaptive loops and test with 20 pilot students first.',
    progress_since_last: 'Completed 30 student discovery interviews.',
    action_items: [
      { title: 'Ship clickable prototype for Grade 8 Math', dueDate: '2026-12-22' },
      { title: 'Share pilot feedback summary', dueDate: '2026-12-26' },
    ],
    next_meeting_recommendation: 'Review pilot retention metrics in 2 weeks.',
    progress_status: 'On track',
    status: 'submitted',
    submitted_at: new Date().toISOString(),
    founder_feedback: {
      rating: 4,
      comment: 'Super clear feedback on tightening our pilot loop!',
      created_at: new Date().toISOString(),
    },
  },
  {
    id: 'demo-rep-2',
    session_id: 'demo-s2',
    startup_id: 'demo-paynest',
    startup_name: 'PayNest',
    session_date: '2026-12-12',
    discussion_topics: '[DEMO] Compliance milestones and banking partner KYC timeline.',
    key_challenges: 'Waiting on PA/PG compliance sign-off.',
    advice_provided: 'Keep enterprise onboarding paused until KYC clears; prep sandbox demos.',
    progress_since_last: 'Integrated Tally & Zoho Books sandbox.',
    action_items: [{ title: 'Complete RBI compliance checklist', dueDate: '2026-12-30' }],
    next_meeting_recommendation: 'Follow up after compliance audit.',
    progress_status: 'Needs attention',
    status: 'submitted',
    submitted_at: new Date().toISOString(),
    founder_feedback: null,
  },
];

function SessionsView({ sessions, startups, onOpenSchedule, onMutate, onRefresh }: any) {
  const [activeTab, setActiveTab] = useState<'Requests' | 'Upcoming' | 'Past' | 'Reports'>('Upcoming');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedStartupFilter, setSelectedStartupFilter] = useState('All');
  const [selectedSessionDrawer, setSelectedSessionDrawer] = useState<any | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [reports, setReports] = useState<any[]>(DEMO_SESSION_REPORTS);
  const [reportModalTarget, setReportModalTarget] = useState<{ session: any; existing?: any; readOnly?: boolean } | null>(null);

  useEffect(() => {
    apiClient
      .get('/mentor/session-reports')
      .then((res) => {
        if (Array.isArray(res.data?.data) && res.data.data.length > 0) {
          setReports(
            res.data.data.map((r: any) => ({
              ...r,
              startup_name: r.startups?.startup_name || r.startup_name || 'Startup',
              session_date: r.mentorship_sessions?.scheduled_date || r.session_date || '',
            }))
          );
        }
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (selectedSessionDrawer) {
      setNotesDraft(selectedSessionDrawer.notes || '');
    }
  }, [selectedSessionDrawer]);

  const counts = useMemo(
    () => ({
      Requests: sessions.filter((s: any) => s.status === 'Pending').length,
      Upcoming: sessions.filter((s: any) => s.status === 'Confirmed').length,
      Past: sessions.filter((s: any) => s.status === 'Completed' || s.status === 'Declined').length,
      Reports: reports.length,
    }),
    [sessions, reports]
  );

  const filteredSessions = useMemo(() => {
    return sessions.filter((s: any) => {
      const matchTab =
        activeTab === 'Requests'
          ? s.status === 'Pending'
          : activeTab === 'Upcoming'
            ? s.status === 'Confirmed'
            : s.status === 'Completed' || s.status === 'Declined';
      const matchStartup = selectedStartupFilter === 'All' || s.startupName === selectedStartupFilter;
      return matchTab && matchStartup;
    });
  }, [sessions, activeTab, selectedStartupFilter]);

  const updateSessionStatus = async (
    id: string,
    status: 'scheduled' | 'completed' | 'declined' | 'cancelled',
    extra: Record<string, any> = {}
  ) => {
    await onMutate({ action: 'update_session', session_id: id, status, ...extra }, `Session ${status}`);
    setSelectedSessionDrawer(null);
    await onRefresh();
  };

  const [drawerMeetingLink, setDrawerMeetingLink] = useState('');
  const [drawerReschedule, setDrawerReschedule] = useState<{ date: string; start: string; end: string } | null>(null);
  const [drawerDeclineOpen, setDrawerDeclineOpen] = useState(false);
  const [drawerDeclineReason, setDrawerDeclineReason] = useState('');

  useEffect(() => {
    if (selectedSessionDrawer) {
      setDrawerMeetingLink(selectedSessionDrawer.meetingLink || '');
      setDrawerReschedule(null);
      setDrawerDeclineOpen(false);
      setDrawerDeclineReason('');
    }
  }, [selectedSessionDrawer]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1A2151]">Sessions</h1>
          <p className="text-sm text-slate-500 mt-1">Manage scheduled, requested, and completed mentorship sessions.</p>
        </div>
        <button
          type="button"
          onClick={onOpenSchedule}
          className="bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-2xs flex items-center space-x-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule session</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg self-start">
          {(['Requests', 'Upcoming', 'Past', 'Reports'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center space-x-2 cursor-pointer ${activeTab === tab ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <span>{tab}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === tab ? 'bg-blue-50 text-[#2563EB]' : 'bg-slate-200 text-slate-600'
                  }`}
              >
                {counts[tab]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedStartupFilter}
            onChange={(e) => setSelectedStartupFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden"
          >
            <option value="All">All Startups</option>
            {startups.map((st: any) => (
              <option key={st.id} value={st.name}>
                {st.name}
              </option>
            ))}
          </select>

          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded text-xs cursor-pointer ${viewMode === 'list' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-500'
                }`}
              title="List view"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`p-1.5 rounded text-xs cursor-pointer ${viewMode === 'calendar' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-500'
                }`}
              title="Calendar view"
            >
              <CalendarIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'Reports' ? (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No session reports submitted yet.
            </div>
          ) : (
            reports.map((rep: any) => {
              const submittedMs = rep.submitted_at ? new Date(rep.submitted_at).getTime() : 0;
              const canEdit =
                rep.status === 'draft' || (submittedMs > 0 && Date.now() - submittedMs <= 24 * 60 * 60 * 1000);
              return (
                <div
                  key={rep.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#1A2151]">{rep.startup_name || 'Startup'}</span>
                      <span className="text-slate-400">· {rep.session_date}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${rep.status === 'submitted'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                      >
                        {rep.status}
                      </span>
                      {rep.progress_status && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${rep.progress_status === 'On track'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : rep.progress_status === 'Behind'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                          {rep.progress_status}
                        </span>
                      )}
                      {rep.founder_feedback ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                          ★ {rep.founder_feedback.rating}/5 Founder
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-medium">
                          Awaiting founder rating
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 line-clamp-2">{rep.discussion_topics || 'Draft report'}</p>
                    {rep.founder_feedback?.comment && (
                      <p className="text-[11px] text-slate-500 italic line-clamp-1">
                        &ldquo;{rep.founder_feedback.comment}&rdquo;
                      </p>
                    )}
                    {Array.isArray(rep.action_items) && rep.action_items.length > 0 && (
                      <p className="text-[11px] text-slate-400">
                        {rep.action_items.length} action {rep.action_items.length === 1 ? 'item' : 'items'}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setReportModalTarget({
                          session: {
                            id: rep.session_id,
                            startupId: rep.startup_id,
                            startupName: rep.startup_name || 'Startup',
                            date: rep.session_date || '',
                          },
                          existing: rep,
                          readOnly: !canEdit,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                    >
                      {canEdit ? 'View / Edit' : 'View'}
                    </button>
                  </div>
                </div>
              );
            })
          )}

        </div>
      ) : viewMode === 'calendar' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredSessions.length === 0 ? (
              <p className="text-xs text-slate-500 col-span-3 text-center py-8">
                No {activeTab.toLowerCase()} sessions in calendar view.
              </p>
            ) : (
              filteredSessions.map((s: any) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedSessionDrawer(s)}
                  className="p-4 border border-slate-200 rounded-xl hover:border-blue-300 cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#2563EB]">{s.date}</span>
                    <StatusChip status={s.status} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{s.title}</p>
                  <p className="text-xs text-slate-500">{s.startupName} · {s.time}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <CalendarIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">No sessions found</p>
          <p className="text-xs text-slate-500 mt-1">There are no {activeTab.toLowerCase()} sessions matching your filters.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Startup</th>
                  <th className="py-3 px-4">Session Title</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredSessions.map((session: any) => (
                  <tr
                    key={session.id}
                    onClick={() => setSelectedSessionDrawer(session)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      <div>{session.date}</div>
                      <div className="text-[11px] text-slate-500 font-normal">{session.time}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <AvatarBadge name={session.startupName} src={session.startupLogo} size="sm" />
                        <span className="font-semibold text-slate-900">{session.startupName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium max-w-xs truncate">{session.title}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{session.mode}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusChip status={session.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end space-x-2">
                        {session.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => updateSessionStatus(session.id, 'scheduled')}
                            className="px-2.5 py-1 text-xs bg-emerald-600 text-white rounded hover:bg-emerald-700"
                          >
                            Confirm
                          </button>
                        )}
                        {session.status === 'Confirmed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateSessionStatus(session.id, 'completed');
                              setReportModalTarget({
                                session: {
                                  id: session.id,
                                  startupId: session.startupId,
                                  startupName: session.startupName,
                                  date: session.date,
                                  discussionTopics: session.discussionTopics || session.agenda || '',
                                  keyChallenges: session.keyChallenges || '',
                                  progressSinceLast: session.progressSinceLast || '',
                                },
                              });
                            }}
                            className="px-2.5 py-1 text-xs bg-[#2563EB] text-white rounded hover:bg-blue-700 cursor-pointer"
                          >
                            Mark done
                          </button>
                        )}
                        {session.status === 'Completed' && (() => {
                          const existing = reports.find((r: any) => r.session_id === session.id);
                          const submittedMs = existing?.submitted_at ? new Date(existing.submitted_at).getTime() : 0;
                          const canEdit =
                            !existing ||
                            existing.status === 'draft' ||
                            (submittedMs > 0 && Date.now() - submittedMs <= 24 * 60 * 60 * 1000);
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setReportModalTarget({
                                  session: {
                                    id: session.id,
                                    startupId: session.startupId,
                                    startupName: session.startupName,
                                    date: session.date,
                                  },
                                  existing,
                                  readOnly: !canEdit,
                                })
                              }
                              className="px-2.5 py-1 text-xs bg-blue-50 text-[#2563EB] border border-blue-200 rounded hover:bg-blue-100 font-medium cursor-pointer"
                            >
                              {existing ? (canEdit ? 'Edit Report' : 'View Report') : 'Submit Report'}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setSelectedSessionDrawer(session)}
                          className="px-2.5 py-1 text-xs border border-slate-200 rounded hover:bg-slate-100 text-slate-600"
                        >
                          View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Session Detail Side Drawer */}
      {reportModalTarget && (
        <SessionReportModal
          session={reportModalTarget.session}
          existingReport={reportModalTarget.existing}
          readOnly={reportModalTarget.readOnly}
          onClose={() => setReportModalTarget(null)}
          onSaved={(saved) => {
            setReports((prev) => {
              const idx = prev.findIndex((x) => x.session_id === saved.session_id);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = saved;
                return next;
              }
              return [saved, ...prev];
            });
          }}
        />
      )}

      {selectedSessionDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-xl h-full shadow-2xl flex flex-col justify-between overflow-y-auto p-6 space-y-6">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <StatusChip status={selectedSessionDrawer.status} />
                <button
                  type="button"
                  onClick={() => setSelectedSessionDrawer(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 space-y-2">
                <h2 className="text-xl font-bold text-[#1A2151]">{selectedSessionDrawer.title}</h2>
                <div className="flex items-center space-x-3">
                  <AvatarBadge name={selectedSessionDrawer.startupName} src={selectedSessionDrawer.startupLogo} size="sm" />
                  <span className="font-semibold text-sm text-slate-800">{selectedSessionDrawer.startupName}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-6 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <div>
                  <span className="text-slate-400 block font-medium">Date &amp; Time</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">
                    {selectedSessionDrawer.date} · {selectedSessionDrawer.time}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Timezone</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">{selectedSessionDrawer.timezone}</span>
                </div>
                <div className="col-span-2 border-t border-slate-200 pt-3">
                  <span className="text-slate-400 block font-medium">Meeting Mode / Link</span>
                  {selectedSessionDrawer.meetingLink ? (
                    <a
                      href={selectedSessionDrawer.meetingLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#2563EB] font-semibold hover:underline flex items-center space-x-1 mt-1"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{selectedSessionDrawer.meetingLink}</span>
                    </a>
                  ) : (
                    <span className="font-semibold text-slate-800 mt-0.5 block">
                      {selectedSessionDrawer.meetingLocation || selectedSessionDrawer.mode}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Agenda &amp; Topics</h3>
                <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {selectedSessionDrawer.agenda || 'No agenda specified.'}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Action Points</h3>
                <div className="space-y-2">
                  {selectedSessionDrawer.actionPoints.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No action points recorded yet.</p>
                  ) : (
                    selectedSessionDrawer.actionPoints.map((ap: any, idx: number) => (
                      <div key={ap.id || idx} className="flex items-center space-x-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(ap.done)}
                          onChange={async (e) => {
                            const updated = selectedSessionDrawer.actionPoints.map((item: any, i: number) =>
                              i === idx ? { ...item, done: e.target.checked } : item
                            );
                            setSelectedSessionDrawer((p: any) => ({ ...p, actionPoints: updated }));
                            await onMutate({
                              action: 'update_session',
                              session_id: selectedSessionDrawer.id,
                              action_points: updated,
                            });
                          }}
                          className="rounded border-slate-300 text-[#2563EB]"
                        />
                        <span className={ap.done ? 'line-through text-slate-400' : ''}>{ap.text || ap}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Private Mentor Notes</h3>
                  <button
                    type="button"
                    onClick={async () => {
                      await onMutate(
                        { action: 'update_session', session_id: selectedSessionDrawer.id, session_notes: notesDraft },
                        'Notes saved'
                      );
                      await onRefresh();
                    }}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Save notes
                  </button>
                </div>
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add confidential notes visible only to you..."
                  className="w-full h-24 p-3 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              {selectedSessionDrawer.status === 'Pending' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Meeting link (optional before confirm)
                  </label>
                  <input
                    type="url"
                    value={drawerMeetingLink}
                    onChange={(e) => setDrawerMeetingLink(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              )}

              {drawerReschedule && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                  <p className="font-semibold text-slate-800">Reschedule Date &amp; Time</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={drawerReschedule.date}
                      onChange={(e) => setDrawerReschedule({ ...drawerReschedule, date: e.target.value })}
                      className="p-1.5 border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="time"
                      value={drawerReschedule.start}
                      onChange={(e) => setDrawerReschedule({ ...drawerReschedule, start: e.target.value })}
                      className="p-1.5 border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="time"
                      value={drawerReschedule.end}
                      onChange={(e) => setDrawerReschedule({ ...drawerReschedule, end: e.target.value })}
                      className="p-1.5 border border-slate-200 rounded bg-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerReschedule(null)}
                      className="px-2.5 py-1 text-slate-600 hover:bg-slate-200 rounded"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onMutate(
                          {
                            action: 'update_session',
                            session_id: selectedSessionDrawer.id,
                            scheduled_date: drawerReschedule.date,
                            start_time: drawerReschedule.start,
                            end_time: drawerReschedule.end,
                          },
                          'Session rescheduled'
                        );
                        setSelectedSessionDrawer(null);
                        await onRefresh();
                      }}
                      className="px-3 py-1 bg-[#2563EB] text-white rounded hover:bg-blue-700"
                    >
                      Save reschedule
                    </button>
                  </div>
                </div>
              )}

              {drawerDeclineOpen && (
                <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg space-y-2 text-xs">
                  <p className="font-semibold text-rose-800">Decline Reason (required)</p>
                  <textarea
                    rows={2}
                    value={drawerDeclineReason}
                    onChange={(e) => setDrawerDeclineReason(e.target.value)}
                    placeholder="Reason for declining..."
                    className="w-full p-2 border border-rose-200 rounded bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerDeclineOpen(false)}
                      className="px-2.5 py-1 text-slate-600"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={!drawerDeclineReason.trim()}
                      onClick={() =>
                        updateSessionStatus(selectedSessionDrawer.id, 'declined', {
                          decline_reason: drawerDeclineReason.trim(),
                        })
                      }
                      className="px-3 py-1 bg-rose-600 disabled:bg-slate-200 text-white rounded"
                    >
                      Confirm decline
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {selectedSessionDrawer.status === 'Pending' && !drawerDeclineOpen && (
                    <button
                      type="button"
                      onClick={() => setDrawerDeclineOpen(true)}
                      className="px-3 py-1.5 text-xs text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-lg"
                    >
                      Decline
                    </button>
                  )}
                  {(selectedSessionDrawer.status === 'Pending' || selectedSessionDrawer.status === 'Confirmed') && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setDrawerReschedule({
                            date: selectedSessionDrawer.date,
                            start: selectedSessionDrawer.startTime || '10:00',
                            end: selectedSessionDrawer.endTime || '11:00',
                          })
                        }
                        className="px-3 py-1.5 text-xs border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSessionStatus(selectedSessionDrawer.id, 'cancelled')}
                        className="px-3 py-1.5 text-xs text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-lg"
                      >
                        Cancel session
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  {selectedSessionDrawer.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSessionStatus(selectedSessionDrawer.id, 'scheduled', {
                          meeting_link: drawerMeetingLink,
                        })
                      }
                      className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg"
                    >
                      Confirm session
                    </button>
                  )}
                  {selectedSessionDrawer.status === 'Confirmed' && (
                    <button
                      type="button"
                      onClick={() => updateSessionStatus(selectedSessionDrawer.id, 'completed')}
                      className="px-4 py-2 text-xs font-medium bg-[#2563EB] text-white hover:bg-blue-700 rounded-lg"
                    >
                      Mark as completed
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   PAGE 3: /mentor/startups
   ========================================================================== */
const DEMO_MENTOR_STARTUPS = [
  {
    id: 'demo-eduspark',
    name: 'EduSpark',
    founder: 'Priya Sharma',
    program: 'Pre-Incubator',
    sector: 'EdTech',
    stage: 'Idea',
    progress: 35,
    status: 'Active',
    bio: '[DEMO] AI-powered micro-learning and adaptive exam prep companion for K-12 students.',
  },
  {
    id: 'demo-paynest',
    name: 'PayNest',
    founder: 'Rahul Mehta',
    program: 'Incubator',
    sector: 'FinTech',
    stage: 'MVP',
    progress: 70,
    status: 'On Hold',
    bio: '[DEMO] Automated B2B invoice reconciliation and instant vendor payout platform for SMBs.',
  },
];

function StartupsView({ startups }: any) {
  const router = useRouter();
  const displayStartups = startups && startups.length > 0 ? startups : DEMO_MENTOR_STARTUPS;
  const [selectedStartupId, setSelectedStartupId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('startup');
  });

  const openDrawer = (id: string) => {
    setSelectedStartupId(id);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/mentor/startups?startup=${encodeURIComponent(id)}`);
    }
  };

  const closeDrawer = () => {
    setSelectedStartupId(null);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/mentor/startups');
    }
  };

  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get('startup');
      setSelectedStartupId(id);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState<'All' | 'Active' | 'On Hold' | 'Completed'>('All');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');
  const [programFilter, setProgramFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const pageSize = 9;

  const industries = useMemo(
    () => Array.from(new Set(displayStartups.map((s: any) => s.sector).filter(Boolean))) as string[],
    [displayStartups]
  );
  const stages = useMemo(
    () => Array.from(new Set(displayStartups.map((s: any) => s.stage).filter(Boolean))) as string[],
    [displayStartups]
  );

  const counts = useMemo(() => {
    return {
      All: displayStartups.length,
      Active: displayStartups.filter((s: any) => (s.status || 'Active') === 'Active').length,
      'On Hold': displayStartups.filter((s: any) => s.status === 'On Hold').length,
      Completed: displayStartups.filter((s: any) => s.status === 'Completed').length,
    };
  }, [displayStartups]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return displayStartups.filter((st: any) => {
      const stStatus = st.status || 'Active';
      const stProg = st.program || 'Incubator';
      const matchesSearch =
        !q ||
        (st.name || '').toLowerCase().includes(q) ||
        (st.founder || '').toLowerCase().includes(q) ||
        (st.sector || '').toLowerCase().includes(q);
      const matchesTab = statusTab === 'All' || stStatus === statusTab;
      const matchesIndustry = industryFilter === 'All' || st.sector === industryFilter;
      const matchesStage = stageFilter === 'All' || st.stage === stageFilter;
      const matchesProgram = programFilter === 'All' || stProg === programFilter;
      return matchesSearch && matchesTab && matchesIndustry && matchesStage && matchesProgram;
    });
  }, [displayStartups, searchTerm, statusTab, industryFilter, stageFilter, programFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const statusBadgeCls = (status: string) => {
    if (status === 'Completed') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (status === 'On Hold') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  const programBadgeCls = (program: string) =>
    program === 'Pre-Incubator'
      ? 'bg-purple-50 text-purple-700 border-purple-200'
      : 'bg-indigo-50 text-indigo-700 border-indigo-200';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#1A2151]">Startup Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          Startups allocated to your mentorship portfolio.
        </p>
      </div>

      {/* Stat Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total', value: counts.All, tone: 'text-[#1A2151]' },
          { label: 'Active', value: counts.Active, tone: 'text-emerald-600' },
          { label: 'On Hold', value: counts['On Hold'], tone: 'text-amber-600' },
          { label: 'Completed', value: counts.Completed, tone: 'text-[#2563EB]' },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Status Tabs + Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Active', 'On Hold', 'Completed'] as const).map((tab) => {
              const active = statusTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                >
                  <span>{tab}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      }`}
                  >
                    {counts[tab]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${viewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
            >
              List
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search startup, founder, or industry..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 pl-9 pr-3 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <select
            value={industryFilter}
            onChange={(e) => {
              setIndustryFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs text-slate-700"
          >
            <option value="All">All Industries</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs text-slate-700"
          >
            <option value="All">All Stages</option>
            {stages.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>

          <select
            value={programFilter}
            onChange={(e) => {
              setProgramFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs text-slate-700"
          >
            <option value="All">All Programs</option>
            <option value="Pre-Incubator">Pre-Incubator</option>
            <option value="Incubator">Incubator</option>
          </select>
        </div>
      </div>

      {/* Listing */}
      {paginated.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">No allocated startups found</p>
          <p className="text-xs text-slate-500 mt-1">
            No startups allocated to you match your current filters.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginated.map((st: any) => {
            const pct = typeof st.progress === 'number' ? st.progress : 40;
            const stStatus = st.status || 'Active';
            const stProg = st.program || 'Incubator';
            return (
              <div
                key={st.id}
                onClick={() => openDrawer(st.id)}
                className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 transition-all shadow-2xs hover:shadow-md cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-3 min-w-0">
                      <AvatarBadge name={st.name} src={st.logo} />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 text-sm truncate">{st.name}</h3>
                        <p className="text-xs text-slate-500 truncate">{st.founder || 'Founder'}</p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${statusBadgeCls(stStatus)}`}>
                      {stStatus}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${programBadgeCls(stProg)}`}>
                      {stProg}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                      {st.sector || 'Technology'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-[#2563EB]">
                      {st.stage || 'Idea'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-semibold text-slate-700 tabular-nums">{pct}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="pt-1 flex justify-end">
                    <span className="text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1">
                      View Profile <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Founder</th>
                <th className="py-3 px-4">Program</th>
                <th className="py-3 px-4">Industry</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">Progress</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((st: any) => {
                const pct = typeof st.progress === 'number' ? st.progress : 40;
                const stStatus = st.status || 'Active';
                const stProg = st.program || 'Incubator';
                return (
                  <tr
                    key={st.id}
                    onClick={() => openDrawer(st.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">{st.name}</td>
                    <td className="py-3 px-4 text-slate-600">{st.founder || 'Founder'}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${programBadgeCls(stProg)}`}>
                        {stProg}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{st.sector || 'Technology'}</td>
                    <td className="py-3 px-4 text-slate-700 font-medium">{st.stage || 'Idea'}</td>
                    <td className="py-3 px-4 w-36">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 tabular-nums">{pct}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeCls(stStatus)}`}>
                        {stStatus}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
          <span>
            Page {safePage} of {totalPages} ({filtered.length} startups)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <MentorStartupDrawer startupId={selectedStartupId} onClose={closeDrawer} />
    </div>
  );
}

/* ==========================================================================
   PAGE 4: /mentor/availability
   ========================================================================== */
function buildInitialWeeklyRanges(mentorData: any): WeeklyRanges {
  const existing = mentorData?.availability_ranges || mentorData?.availability_json?.availability_ranges;
  const legacyGrid = mentorData?.availability_json?.weekly_grid || {};
  const result = {} as WeeklyRanges;
  for (const day of ALL_DAYS) {
    if (existing?.[day] && Array.isArray(existing[day].ranges)) {
      result[day] = {
        enabled: Boolean(existing[day].enabled),
        ranges: existing[day].ranges.length > 0 ? existing[day].ranges : [{ start: '10:00', end: '13:00' }],
      };
    } else if (Array.isArray(legacyGrid[day]) && legacyGrid[day].length > 0) {
      result[day] = {
        enabled: true,
        ranges: legacyGrid[day].map((t: string) =>
          t.includes('-')
            ? { start: t.split('-')[0].trim().slice(0, 5), end: t.split('-')[1].trim().slice(0, 5) }
            : { start: t.slice(0, 5), end: `${String(Math.min(23, (parseInt(t, 10) || 9) + 1)).padStart(2, '0')}:00` }
        ),
      };
    } else {
      result[day] = { enabled: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(day), ranges: [{ start: '10:00', end: '13:00' }] };
    }
  }
  return result;
}

function AvailabilityView({
  mentorData,
  userInfo,
  sessions = [],
  sessionsCount,
  hoursUsed = 0,
  onToggleAvailable,
  onMutate,
  onRefresh,
  onToast,
}: any) {
  const [weeklyRanges, setWeeklyRanges] = useState<WeeklyRanges>(() => buildInitialWeeklyRanges(mentorData));
  const [overrides, setOverrides] = useState<AvailabilityOverride[]>(() =>
    Array.isArray(mentorData?.availability_overrides)
      ? mentorData.availability_overrides
      : Array.isArray(mentorData?.availability_json?.availability_overrides)
        ? mentorData.availability_json.availability_overrides
        : []
  );
  const [sessionDuration, setSessionDuration] = useState<number>(mentorData?.session_duration || 45);
  const [bufferMinutes, setBufferMinutes] = useState<number>(mentorData?.buffer_minutes ?? 15);
  const [maxPerDay, setMaxPerDay] = useState<number>(mentorData?.max_sessions_per_day || 4);
  const [hoursPerMonth, setHoursPerMonth] = useState<number>(mentorData?.availability_hours_per_month || 10);
  const [timezone, setTimezone] = useState(mentorData?.timezone || 'Asia/Kolkata');
  const [meetingMode, setMeetingMode] = useState(mentorData?.preferred_meeting_mode || 'Online');
  const [meetingLink, setMeetingLink] = useState(
    mentorData?.calendar_url || mentorData?.availability_json?.default_meeting_link || ''
  );
  const [saving, setSaving] = useState(false);
  const [targetPeriod, setTargetPeriod] = useState<'weekly' | 'monthly'>('weekly');

  useEffect(() => {
    if (!mentorData) return;
    setWeeklyRanges(buildInitialWeeklyRanges(mentorData));
    setOverrides(
      Array.isArray(mentorData?.availability_overrides)
        ? mentorData.availability_overrides
        : Array.isArray(mentorData?.availability_json?.availability_overrides)
          ? mentorData.availability_json.availability_overrides
          : []
    );
    setSessionDuration(mentorData?.session_duration || 45);
    setBufferMinutes(mentorData?.buffer_minutes ?? 15);
    setMaxPerDay(mentorData?.max_sessions_per_day || 4);
    setHoursPerMonth(mentorData?.availability_hours_per_month || 10);
    setTimezone(mentorData?.timezone || DEFAULT_TIMEZONE);
    setMeetingMode(mentorData?.preferred_meeting_mode || 'Online');
    setMeetingLink(mentorData?.calendar_url || mentorData?.availability_json?.default_meeting_link || '');
  }, [mentorData]);

  // Custom Availability form state
  const [customTab, setCustomTab] = useState<'extra' | 'block' | 'holiday' | 'leave'>('extra');
  const [ovDate, setOvDate] = useState('');
  const [ovStart, setOvStart] = useState('10:00');
  const [ovEnd, setOvEnd] = useState('12:00');
  const [ovFullDayBlock, setOvFullDayBlock] = useState(true);
  const [ovHolidayDates, setOvHolidayDates] = useState('');
  const [ovLeaveFrom, setOvLeaveFrom] = useState('');
  const [ovLeaveTo, setOvLeaveTo] = useState('');
  const [ovReason, setOvReason] = useState('');

  // My Bookings sub-tabs & reschedule modal
  const [bookingTab, setBookingTab] = useState<'Upcoming' | 'Completed' | 'Cancelled' | 'Rescheduled'>('Upcoming');
  const [rescheduleTarget, setRescheduleTarget] = useState<any | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedStart, setReschedStart] = useState('10:00');
  const [reschedEnd, setReschedEnd] = useState('10:45');
  const [bookingActionBusy, setBookingActionBusy] = useState<string | null>(null);

  const dayErrors = useMemo(() => {
    const errs: Partial<Record<DayKey, string>> = {};
    for (const day of ALL_DAYS) {
      if (weeklyRanges[day]?.enabled) {
        const msg = validateDayRanges(weeklyRanges[day].ranges || []);
        if (msg) errs[day] = msg;
      }
    }
    return errs;
  }, [weeklyRanges]);

  const copyMondayToAll = () => {
    const mon = weeklyRanges.Mon;
    setWeeklyRanges((prev) => {
      const next = { ...prev };
      for (const day of ALL_DAYS) {
        next[day] = { enabled: mon.enabled, ranges: mon.ranges.map((r) => ({ ...r })) };
      }
      return next;
    });
  };

  const handleAddOverride = () => {
    if (customTab === 'extra') {
      if (!ovDate || !ovStart || !ovEnd || ovEnd <= ovStart) {
        onToast?.('Select a valid date and start/end time range', 'error');
        return;
      }
      setOverrides((p) => [...p, { id: `ov-${Date.now()}`, type: 'extra', date: ovDate, start: ovStart, end: ovEnd, reason: ovReason.trim() }]);
    } else if (customTab === 'block') {
      if (!ovDate) {
        onToast?.('Select a date to block', 'error');
        return;
      }
      if (!ovFullDayBlock && (!ovStart || !ovEnd || ovEnd <= ovStart)) {
        onToast?.('Select a valid start and end time to block', 'error');
        return;
      }
      setOverrides((p) => [
        ...p,
        {
          id: `ov-${Date.now()}`,
          type: 'block',
          date: ovDate,
          ...(ovFullDayBlock ? {} : { start: ovStart, end: ovEnd }),
          reason: ovReason.trim(),
        },
      ]);
    } else if (customTab === 'holiday') {
      const dates = ovHolidayDates
        .split(/[,\s]+/)
        .map((d) => d.trim())
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
      if (dates.length === 0) {
        onToast?.('Enter one or more dates (YYYY-MM-DD, comma-separated)', 'error');
        return;
      }
      setOverrides((p) => [...p, { id: `ov-${Date.now()}`, type: 'holiday', dates, reason: ovReason.trim() || 'Holiday' }]);
      setOvHolidayDates('');
    } else if (customTab === 'leave') {
      if (!ovLeaveFrom || !ovLeaveTo || ovLeaveTo < ovLeaveFrom) {
        onToast?.('Select a valid leave date range (To >= From)', 'error');
        return;
      }
      setOverrides((p) => [...p, { id: `ov-${Date.now()}`, type: 'leave', fromDate: ovLeaveFrom, toDate: ovLeaveTo, reason: ovReason.trim() || 'Temporary Leave' }]);
      setOvLeaveFrom('');
      setOvLeaveTo('');
    }
    setOvReason('');
  };

  const handleSave = async () => {
    const firstErr = Object.entries(dayErrors)[0];
    if (firstErr) {
      onToast?.(`${firstErr[0]}: ${firstErr[1]}`, 'error');
      return;
    }

    const legacyGrid: Record<string, string[]> = {};
    for (const day of ALL_DAYS) {
      legacyGrid[day] = weeklyRanges[day]?.enabled
        ? weeklyRanges[day].ranges.map((r) => `${r.start}-${r.end}`)
        : [];
    }

    setSaving(true);
    try {
      await onMutate(
        {
          action: 'save_availability',
          weekly_grid: legacyGrid,
          availability_ranges: weeklyRanges,
          availability_overrides: overrides,
          session_duration: sessionDuration,
          buffer_minutes: bufferMinutes,
          max_sessions_per_day: maxPerDay,
          timezone,
          preferred_meeting_mode: meetingMode,
          default_meeting_link: meetingLink,
        },
        'Availability preferences saved'
      );
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const { weekStart, weekEnd } = useMemo(
    () => getCurrentWeekDates(DEFAULT_TIMEZONE),
    []
  );
  const { monthStart, monthEnd } = useMemo(
    () => getCurrentMonthDates(DEFAULT_TIMEZONE),
    []
  );

  const weeklySummary = useMemo(
    () =>
      computeHoursSummary({
        startDate: weekStart,
        endDate: weekEnd,
        timezone: DEFAULT_TIMEZONE,
        weeklyRanges,
        overrides,
        sessions,
      }),
    [weekStart, weekEnd, weeklyRanges, overrides, sessions]
  );

  const monthlySummary = useMemo(
    () =>
      computeHoursSummary({
        startDate: monthStart,
        endDate: monthEnd,
        timezone: DEFAULT_TIMEZONE,
        weeklyRanges,
        overrides,
        sessions,
      }),
    [monthStart, monthEnd, weeklyRanges, overrides, sessions]
  );

  const activeSummary = targetPeriod === 'weekly' ? weeklySummary : monthlySummary;
  const weeklyTargetHours = weeklySummary.target;
  const activeSessionsCount = activeSummary.sessions;
  const usedHrs = activeSummary.booked;
  const activeTargetHrs = activeSummary.target;
  const remainingHrs = activeSummary.remaining;
  const pct = activeSummary.pct;
  const activeDays = ALL_DAYS.filter((d) => weeklyRanges[d]?.enabled && (weeklyRanges[d]?.ranges || []).length > 0);

  const previewSlots = useMemo(() => {
    const out: string[] = [];
    const today = new Date();
    for (let offset = 0; offset < 7 && out.length < 6; offset++) {
      const d = new Date(today.getTime() + offset * 86400000);
      const dateStr = d.toLocaleDateString('en-CA', { timeZone: timezone || 'UTC' });
      const daySlots = generateSlotsForDate({
        dateStr,
        timezone,
        weeklyRanges,
        overrides,
        durationMin: sessionDuration,
        bufferMin: bufferMinutes,
        maxPerDay,
        bookedSessions: sessions.map((s: any) => ({
          scheduled_date: s.date,
          start_time: s.startTime,
          end_time: s.endTime || s.startTime,
          status: s.status,
        })),
      });
      for (const sl of daySlots) {
        if (out.length >= 6) break;
        out.push(`${dateStr.slice(5)} ${sl.start}–${sl.end}`);
      }
    }
    return out;
  }, [timezone, weeklyRanges, overrides, sessionDuration, bufferMinutes, maxPerDay, sessions]);

  const filteredBookings = useMemo(() => {
    return sessions.filter((s: any) => {
      if (bookingTab === 'Upcoming') return s.status === 'Confirmed' || s.status === 'Pending';
      if (bookingTab === 'Completed') return s.status === 'Completed';
      if (bookingTab === 'Cancelled') return s.status === 'Cancelled' || s.status === 'Declined';
      return s.status === 'Rescheduled';
    });
  }, [sessions, bookingTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1A2151]">Availability</h1>
          <p className="text-sm text-slate-500 mt-1">Configure your weekly hours, overrides, booking rules, and sessions.</p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-2xs self-start sm:self-auto inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Save changes</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* A. Weekly Availability (Mon-Sun with multi-ranges) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#1A2151]">Weekly Availability (Mon–Sun)</h2>
                <p className="text-xs text-slate-500">Toggle days and add one or more start–end time windows.</p>
              </div>
              <button
                type="button"
                onClick={copyMondayToAll}
                className="px-3 py-1.5 text-xs border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 font-medium self-start sm:self-auto cursor-pointer"
              >
                Copy Monday to all days
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {ALL_DAYS.map((day) => {
                const dayCfg = weeklyRanges[day] || { enabled: false, ranges: [] };
                const err = dayErrors[day];
                return (
                  <div key={day} className="py-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-center gap-3 w-28 shrink-0 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setWeeklyRanges((p) => ({
                              ...p,
                              [day]: { ...dayCfg, enabled: !dayCfg.enabled },
                            }))
                          }
                          className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${dayCfg.enabled ? 'bg-[#2563EB]' : 'bg-slate-300'
                            }`}
                        >
                          <div
                            className={`bg-white w-4 h-4 rounded-full shadow transform transition-transform ${dayCfg.enabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                          />
                        </button>
                        <span className="font-semibold text-slate-800">{day}</span>
                      </div>

                      {!dayCfg.enabled ? (
                        <span className="text-slate-400 py-1">Unavailable</span>
                      ) : (
                        <div className="flex-1 space-y-2">
                          {dayCfg.ranges.map((r, idx) => (
                            <div key={idx} className="flex flex-wrap items-center gap-2">
                              <input
                                type="time"
                                value={r.start}
                                onChange={(e) =>
                                  setWeeklyRanges((p) => ({
                                    ...p,
                                    [day]: {
                                      ...dayCfg,
                                      ranges: dayCfg.ranges.map((item, i) =>
                                        i === idx ? { ...item, start: e.target.value } : item
                                      ),
                                    },
                                  }))
                                }
                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="time"
                                value={r.end}
                                onChange={(e) =>
                                  setWeeklyRanges((p) => ({
                                    ...p,
                                    [day]: {
                                      ...dayCfg,
                                      ranges: dayCfg.ranges.map((item, i) =>
                                        i === idx ? { ...item, end: e.target.value } : item
                                      ),
                                    },
                                  }))
                                }
                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                              />
                              {dayCfg.ranges.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWeeklyRanges((p) => ({
                                      ...p,
                                      [day]: {
                                        ...dayCfg,
                                        ranges: dayCfg.ranges.filter((_, i) => i !== idx),
                                      },
                                    }))
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {idx === dayCfg.ranges.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWeeklyRanges((p) => ({
                                      ...p,
                                      [day]: {
                                        ...dayCfg,
                                        ranges: [...dayCfg.ranges, { start: '14:00', end: '17:00' }],
                                      },
                                    }))
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add range</span>
                                </button>
                              )}
                            </div>
                          ))}
                          {err && <p className="text-[11px] text-rose-600 font-medium">{err}</p>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* B. Custom Availability */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#1A2151]">Custom Availability</h2>
                <p className="text-xs text-slate-500">Block/leave entries override weekly and extra slots.</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { k: 'extra', l: 'Extra Slot' },
                  { k: 'block', l: 'Block Date/Time' },
                  { k: 'holiday', l: 'Holidays' },
                  { k: 'leave', l: 'Temporary Leave' },
                ] as const).map((t) => (
                  <button
                    key={t.k}
                    type="button"
                    onClick={() => setCustomTab(t.k)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${customTab === t.k ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                  >
                    {t.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              {(customTab === 'extra' || customTab === 'block') && (
                <>
                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 font-medium mb-1">Date</label>
                    <input type="date" value={ovDate} onChange={(e) => setOvDate(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                  </div>
                  {customTab === 'block' && (
                    <div className="sm:col-span-2 flex items-center gap-1.5 pb-2">
                      <input type="checkbox" checked={ovFullDayBlock} onChange={(e) => setOvFullDayBlock(e.target.checked)} className="accent-[#2563EB]" />
                      <span>Full day</span>
                    </div>
                  )}
                  {(customTab === 'extra' || !ovFullDayBlock) && (
                    <>
                      <div className="sm:col-span-2">
                        <label className="block text-slate-600 font-medium mb-1">Start</label>
                        <input type="time" value={ovStart} onChange={(e) => setOvStart(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-slate-600 font-medium mb-1">End</label>
                        <input type="time" value={ovEnd} onChange={(e) => setOvEnd(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                      </div>
                    </>
                  )}
                </>
              )}

              {customTab === 'holiday' && (
                <div className="sm:col-span-7">
                  <label className="block text-slate-600 font-medium mb-1">Holiday Dates (YYYY-MM-DD, comma-separated)</label>
                  <input
                    type="text"
                    value={ovHolidayDates}
                    onChange={(e) => setOvHolidayDates(e.target.value)}
                    placeholder="2026-12-25, 2026-12-31"
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              {customTab === 'leave' && (
                <>
                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 font-medium mb-1">From Date</label>
                    <input type="date" value={ovLeaveFrom} onChange={(e) => setOvLeaveFrom(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 font-medium mb-1">To Date</label>
                    <input type="date" value={ovLeaveTo} onChange={(e) => setOvLeaveTo(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                  </div>
                </>
              )}

              <div className="sm:col-span-3">
                <label className="block text-slate-600 font-medium mb-1">Note (optional)</label>
                <input type="text" value={ovReason} onChange={(e) => setOvReason(e.target.value)} placeholder="Reason..." className="w-full p-2 border border-slate-200 rounded-lg" />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddOverride}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {overrides.length === 0 ? (
              <p className="text-slate-400 text-center py-3 border border-dashed border-slate-200 rounded-lg">
                No custom availability overrides added yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {overrides.map((ov) => (
                  <div key={ov.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${ov.type === 'extra' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                      >
                        {ov.type}
                      </span>
                      <span className="font-medium text-slate-800">
                        {ov.type === 'leave'
                          ? `${ov.fromDate} → ${ov.toDate}`
                          : ov.type === 'holiday'
                            ? (ov.dates || []).join(', ')
                            : `${ov.date}${ov.start && ov.end ? ` · ${ov.start}–${ov.end}` : ' (Full day)'}`}
                      </span>
                      {ov.reason && <span className="text-slate-500">· {ov.reason}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOverrides((p) => p.filter((x) => x.id !== ov.id))}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* C. Session Preferences */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1A2151]">Session Preferences</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Duration</label>
                <select
                  value={sessionDuration}
                  onChange={(e) => setSessionDuration(Number(e.target.value))}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Buffer Between Sessions</label>
                <select
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Max Sessions / Day</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxPerDay}
                  onChange={(e) => setMaxPerDay(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+05:30)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT, UTC+08:00)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST, UTC+04:00)</option>
                  <option value="Europe/London">Europe/London (GMT/BST, UTC+00:00)</option>
                  <option value="America/New_York">America/New_York (EST, UTC-05:00)</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Meeting Mode</label>
                <select
                  value={meetingMode}
                  onChange={(e) => setMeetingMode(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Online">Online</option>
                  <option value="Offline">Offline</option>
                  <option value="Both">Both</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Weekly Target (Auto)</label>
                <div className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-slate-50 text-slate-700 font-semibold">
                  {weeklyTargetHours} hrs
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Default Video Conference URL</label>
                <input
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full p-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="flex items-center justify-between border border-slate-200 rounded-lg p-3 bg-slate-50">
                <div>
                  <span className="font-semibold text-slate-900 block">Accepting Startups</span>
                  <span className="text-[11px] text-slate-500">Allow new bookings</span>
                </div>
                <button
                  type="button"
                  onClick={onToggleAvailable}
                  className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${mentorData?.is_available ? 'bg-[#2563EB]' : 'bg-slate-300'
                    }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${mentorData?.is_available ? 'translate-x-4' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* D. My Bookings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-[#1A2151]">My Bookings</h2>
              <div className="flex flex-wrap gap-1.5">
                {(['Upcoming', 'Completed', 'Cancelled', 'Rescheduled'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBookingTab(t)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${bookingTab === t ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <p className="text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-lg">
                No {bookingTab.toLowerCase()} bookings.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredBookings.map((b: any) => (
                  <div key={b.id} className="p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{b.startupName} · {b.title}</p>
                      <p className="text-slate-500 mt-0.5">
                        {b.date} · {b.time || b.startTime} · {b.mode}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusChip status={b.status} />
                      {bookingTab === 'Upcoming' && (
                        <>
                          <button
                            type="button"
                            disabled={bookingActionBusy === b.id}
                            onClick={() => {
                              setRescheduleTarget(b);
                              setReschedDate(b.date);
                              setReschedStart(b.startTime || '10:00');
                              setReschedEnd(b.endTime || '10:45');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            disabled={bookingActionBusy === b.id}
                            onClick={async () => {
                              setBookingActionBusy(b.id);
                              await onMutate(
                                { action: 'update_session', session_id: b.id, status: 'cancelled' },
                                'Booking cancelled — slot is now free'
                              );
                              await onRefresh();
                              setBookingActionBusy(null);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                {targetPeriod === 'weekly' ? 'Target weekly hours' : 'Target monthly hours'}
              </h3>
              <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                {(['weekly', 'monthly'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTargetPeriod(p)}
                    className={`px-2 py-0.5 rounded-md font-medium capitalize transition-colors cursor-pointer ${
                      targetPeriod === p
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <span className="text-2xl font-bold text-[#1A2151]">
                  {usedHrs} / {activeTargetHrs} hrs
                </span>
                <span className="text-xs text-slate-500 ml-1">
                  ({activeSessionsCount} {activeSessionsCount === 1 ? 'session' : 'sessions'})
                </span>
              </div>
              <span className="text-xs font-semibold text-[#2563EB]">{pct}%</span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div className="bg-[#2563EB] h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[11px] text-slate-500">
              {activeTargetHrs > 0
                ? `${remainingHrs} ${remainingHrs === 1 ? 'hour' : 'hours'} remaining this ${targetPeriod === 'weekly' ? 'week' : 'month'}.`
                : `Set weekly hours or overrides to calculate your ${targetPeriod} target.`}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center space-x-2 text-[#2563EB]">
              <Eye className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">Founder View Preview</span>
            </div>
            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-2 text-xs">
              <p className="font-semibold text-slate-900">
                Book {sessionDuration}m with {userInfo?.fullName || 'Mentor'} ({bufferMinutes}m buffer)
              </p>
              <p className="text-slate-500 text-[11px]">
                Available days: {activeDays.length > 0 ? activeDays.join(', ') : 'None selected'} · {timezone}
              </p>
              <div className="flex gap-1.5 flex-wrap pt-1">
                {previewSlots.length > 0 ? (
                  previewSlots.map((slot) => (
                    <span
                      key={slot}
                      className="px-2 py-1 bg-white border border-blue-200 text-[#2563EB] font-medium rounded text-[10px]"
                    >
                      {slot}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400">Configure weekly/custom ranges to generate slots.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#1A2151]">Reschedule Session</h3>
            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Date</label>
                <input type="date" value={reschedDate} onChange={(e) => setReschedDate(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Start</label>
                  <input type="time" value={reschedStart} onChange={(e) => setReschedStart(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">End</label>
                  <input type="time" value={reschedEnd} onChange={(e) => setReschedEnd(e.target.value)} className="w-full p-2 border border-slate-200 rounded-lg" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleTarget(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onMutate(
                    {
                      action: 'update_session',
                      session_id: rescheduleTarget.id,
                      status: 'rescheduled',
                      scheduled_date: reschedDate,
                      start_time: reschedStart,
                      end_time: reschedEnd,
                    },
                    'Session rescheduled'
                  );
                  setRescheduleTarget(null);
                  await onRefresh();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
              >
                Save Reschedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   PAGE 5: /mentor/feedback
   ========================================================================== */
function FeedbackView({ sessions, feedbackList, avgRating, ratingDistribution, onMutate, onRefresh }: any) {
  const dueSessions = useMemo(
    () => sessions.filter((s: any) => s.status === 'Completed' && !s.mentorFeedback),
    [sessions]
  );

  const [evalSession, setEvalSession] = useState<any | null>(null);
  const [ratings, setRatings] = useState({ preparedness: 5, clarity: 5, progress: 5 });
  const [actionPoints, setActionPoints] = useState<string[]>([]);
  const [newApInput, setNewApInput] = useState('');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openEvaluate = (session: any) => {
    setEvalSession(session);
    setActionPoints((session.actionPoints || []).map((ap: any) => ap.text || String(ap)));
    setFeedbackNote(session.mentorFeedback || '');
  };

  const submitEvaluation = async () => {
    if (!evalSession) return;
    setSubmitting(true);
    try {
      await onMutate(
        {
          action: 'submit_feedback',
          session_id: evalSession.id,
          scores: ratings,
          mentor_feedback: feedbackNote || `Preparedness: ${ratings.preparedness}/5, Clarity: ${ratings.clarity}/5, Progress: ${ratings.progress}/5`,
          action_points: actionPoints.map((text, idx) => ({ id: `ap-${Date.now()}-${idx}`, text, done: false })),
        },
        'Session evaluation submitted'
      );
      setEvalSession(null);
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1A2151]">Feedback</h1>
          <p className="text-sm text-slate-500 mt-1">Submit post-session evaluations and review founder ratings.</p>
        </div>
        {dueSessions.length > 0 && (
          <button
            type="button"
            onClick={() => openEvaluate(dueSessions[0])}
            className="bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
          >
            Write feedback
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#1A2151]">Feedback Due ({dueSessions.length})</h2>
        {dueSessions.length === 0 ? (
          <div className="py-6 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
            All completed sessions have been evaluated.
          </div>
        ) : (
          <div className="space-y-3">
            {dueSessions.map((s: any) => (
              <div
                key={s.id}
                className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="flex items-center space-x-3">
                  <AvatarBadge name={s.startupName} src={s.startupLogo} />
                  <div>
                    <p className="font-semibold text-sm text-slate-900">
                      {s.startupName} · {s.title}
                    </p>
                    <p className="text-xs text-slate-500">Session completed on {s.date}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEvaluate(s)}
                  className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-blue-700 shrink-0 cursor-pointer"
                >
                  Evaluate session
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <h2 className="text-base font-semibold text-[#1A2151]">Ratings Received</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-center md:border-r border-slate-200">
            <span className="text-4xl font-extrabold text-[#1A2151]">{avgRating > 0 ? avgRating : '—'}</span>
            <div className="flex justify-center text-amber-400 my-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className={`w-4 h-4 ${i <= Math.round(avgRating) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                />
              ))}
            </div>
            <span className="text-xs text-slate-500">Overall Mentor Score</span>
          </div>

          <div className="md:col-span-2 space-y-2 text-xs text-slate-600">
            {feedbackList.length === 0 ? (
              <p>Founder ratings will appear here once startups complete sessions and leave feedback.</p>
            ) : (
              <>
                <p>
                  Based on <strong className="text-slate-900">{feedbackList.length}</strong> verified founder{' '}
                  {feedbackList.length === 1 ? 'review' : 'reviews'} across your mentorship sessions.
                </p>
                <div className="space-y-1.5 pt-1">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = Number(ratingDistribution?.[star] || 0);
                    const totalRated = feedbackList.filter((f: any) => f.rating).length;
                    const barPct = totalRated > 0 ? Math.round((count / totalRated) * 100) : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-[11px]">
                        <span className="w-8 text-slate-600 font-medium">{star} ★</span>
                        <div className="flex-1 bg-slate-200 h-2 rounded-full overflow-hidden">
                          <div className="bg-amber-400 h-full rounded-full" style={{ width: `${barPct}%` }} />
                        </div>
                        <span className="w-7 text-right text-slate-500">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {feedbackList.map((fb: any) => (
            <div key={fb.id} className="p-4 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-900">{fb.startupName}</span>
                  <span className="text-slate-400">· {fb.founderName}</span>
                </div>
                <div className="flex items-center text-amber-500">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span className="ml-1 font-bold text-slate-800">{fb.rating}.0</span>
                </div>
              </div>
              <p className="text-slate-700 leading-relaxed">&ldquo;{fb.comment}&rdquo;</p>
              <div className="flex gap-2 pt-1">
                {(fb.tags || []).map((t: string) => (
                  <span key={t} className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {evalSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1A2151]">
                Evaluate Session · {evalSession.startupName}
              </h3>
              <button type="button" onClick={() => setEvalSession(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {(['preparedness', 'clarity', 'progress'] as const).map((crit) => (
                <div key={crit} className="flex items-center justify-between">
                  <span className="capitalize font-medium text-slate-700">{crit} Rating</span>
                  <div className="flex items-center space-x-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        onClick={() => setRatings((prev) => ({ ...prev, [crit]: star }))}
                        className={`w-5 h-5 cursor-pointer ${star <= ratings[crit] ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                          }`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-medium text-slate-700">Action Points for Founder</label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  placeholder="Add action item..."
                  value={newApInput}
                  onChange={(e) => setNewApInput(e.target.value)}
                  className="flex-1 p-2 border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newApInput.trim()) {
                      setActionPoints((prev) => [...prev, newApInput.trim()]);
                      setNewApInput('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 font-medium"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-1 pt-1">
                {actionPoints.map((ap, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between bg-slate-50 p-2 rounded border border-slate-200"
                  >
                    <span>{ap}</span>
                    <button
                      type="button"
                      onClick={() => setActionPoints((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="text-xs space-y-1">
              <label className="block font-medium text-slate-700">Detailed Mentor Evaluation</label>
              <textarea
                value={feedbackNote}
                onChange={(e) => setFeedbackNote(e.target.value)}
                placeholder="Key takeaways and tactical advice..."
                className="w-full h-24 p-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEvalSession(null)}
                className="px-3 py-1.5 text-xs text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={submitEvaluation}
                className="px-4 py-2 text-xs bg-[#2563EB] text-white font-medium rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit feedback</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   PAGE 6: /mentor/profile
   ========================================================================== */
const MENTORSHIP_TYPE_OPTIONS = [
  'Founder guidance',
  'Mock pitch',
  'Go-to-market',
  'Fundraising',
  'Resume/career review',
];

const INDUSTRY_OPTIONS = ['FinTech', 'Healthcare', 'EdTech', 'SaaS', 'E-commerce', 'AgriTech', 'CleanTech'];
const SKILL_OPTIONS = ['Business Strategy', 'AI', 'Finance', 'Marketing', 'Sales', 'Product', 'Fundraising', 'Operations'];
const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Kannada', 'Bengali'];

function isValidHttpUrl(val: string): boolean {
  if (!val.trim()) return true;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidPhone(val: string): boolean {
  if (!val.trim()) return true;
  return /^\+?[0-9\s\-()]{7,20}$/.test(val.trim());
}

function ProfileView({ userInfo, mentorData, stats, feedbackList = [], onMutate, onRefresh, onToast }: any) {
  const [profileData, setProfileData] = useState({
    name: userInfo?.fullName || '',
    phone: mentorData?.phone || userInfo?.phone || '',
    jobTitle: mentorData?.availability_json?.job_title || '',
    company: mentorData?.company_background || '',
    bio: mentorData?.bio || '',
    photoUrl: mentorData?.photo_url || userInfo?.avatar || '',
    mentorType: (mentorData?.mentor_type || 'General') as 'General' | 'Domain-Specific',
    primaryExpertise: mentorData?.availability_json?.primary_expertise || mentorData?.expertise_areas?.[0] || 'B2B SaaS',
    smeSpecialization: mentorData?.availability_json?.sme_specialization || '',
    industries: Array.isArray(mentorData?.industries) ? mentorData.industries : [],
    skills: Array.isArray(mentorData?.skills) ? mentorData.skills : [],
    yearsExp: mentorData?.years_of_experience || 5,
    qualifications: mentorData?.qualifications || '',
    experience: Array.isArray(mentorData?.experience) ? mentorData.experience : [],
    education: Array.isArray(mentorData?.education) ? mentorData.education : [],
    certifications: Array.isArray(mentorData?.certifications) ? mentorData.certifications : [],
    languages: Array.isArray(mentorData?.languages) ? mentorData.languages : [],
    mentorshipTypes: Array.isArray(mentorData?.mentorship_types) ? mentorData.mentorship_types : [],
    isPaid: Boolean(mentorData?.pricing?.is_paid),
    sessionRate: mentorData?.pricing?.rate ? String(mentorData.pricing.rate) : '',
    linkedin: mentorData?.linkedin_url || '',
    github: mentorData?.github_url || '',
    portfolio: mentorData?.portfolio_url || '',
    website: mentorData?.website || '',
    expertiseChips: Array.isArray(mentorData?.expertise_areas) ? mentorData.expertise_areas : [],
  });
  const [newChip, setNewChip] = useState('');
  const [customIndustry, setCustomIndustry] = useState('');
  const [skillSearch, setSkillSearch] = useState('');
  const [customLanguage, setCustomLanguage] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast?.('Please select an image file (PNG, JPG, WebP)', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onToast?.('Photo must be 2MB or smaller', 'error');
      return;
    }
    setUploadingPhoto(true);
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${mentorData?.id || userInfo?.id || 'mentor'}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('mentor-photos')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('mentor-photos').getPublicUrl(path);
      if (pub?.publicUrl) {
        setProfileData((p) => ({ ...p, photoUrl: pub.publicUrl }));
        onToast?.('Photo uploaded — click Save profile to apply', 'success');
      }
    } catch (err: any) {
      onToast?.(err?.message || 'Failed to upload photo', 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      onToast?.('Enter your current password', 'error');
      return;
    }
    if (newPassword.length < 8) {
      onToast?.('New password must be at least 8 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast?.('New password and confirmation do not match', 'error');
      return;
    }
    if (newPassword === currentPassword) {
      onToast?.('New password must differ from current password', 'error');
      return;
    }
    const email = userInfo?.email;
    if (!email) {
      onToast?.('Unable to verify account email', 'error');
      return;
    }

    setChangingPassword(true);
    try {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (verifyErr) {
        onToast?.('Current password is incorrect', 'error');
        return;
      }

      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) {
        onToast?.(updateErr.message || 'Failed to update password', 'error');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast?.('Password updated successfully', 'success');
    } catch (err: any) {
      onToast?.(err?.message || 'Failed to update password', 'error');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSave = async () => {
    if (!isValidPhone(profileData.phone)) {
      onToast?.('Please enter a valid phone number (7–20 digits, optional +country code)', 'error');
      return;
    }
    if (!isValidHttpUrl(profileData.linkedin) || !isValidHttpUrl(profileData.github) || !isValidHttpUrl(profileData.portfolio)) {
      onToast?.('Please enter valid URLs starting with https:// or http://', 'error');
      return;
    }
    const invalidCertUrl = (profileData.certifications || []).some((c: any) => c?.url && !isValidHttpUrl(String(c.url)));
    if (invalidCertUrl) {
      onToast?.('Certification URLs must start with https:// or http://', 'error');
      return;
    }
    const rateNum = profileData.isPaid ? Number(profileData.sessionRate) : 0;
    if (profileData.isPaid && (!rateNum || rateNum <= 0)) {
      onToast?.('Enter a valid rate per session for paid mentorship', 'error');
      return;
    }

    const cleanedExperience = (profileData.experience || [])
      .filter((r: any) => r?.role?.trim() || r?.company?.trim())
      .map((r: any) => ({
        role: String(r.role || '').trim(),
        company: String(r.company || '').trim(),
        years: String(r.years || '').trim(),
      }));
    const cleanedEducation = (profileData.education || [])
      .filter((r: any) => r?.qualification?.trim() || r?.institution?.trim())
      .map((r: any) => ({
        qualification: String(r.qualification || '').trim(),
        institution: String(r.institution || '').trim(),
        year: String(r.year || '').trim(),
      }));
    const cleanedCerts = (profileData.certifications || [])
      .filter((r: any) => r?.name?.trim() || r?.issuer?.trim())
      .map((r: any) => ({
        name: String(r.name || '').trim(),
        issuer: String(r.issuer || '').trim(),
        year: String(r.year || '').trim(),
        url: String(r.url || '').trim(),
      }));

    setSaving(true);
    try {
      await onMutate(
        {
          action: 'save_profile',
          full_name: profileData.name,
          phone: profileData.phone.trim(),
          job_title: profileData.jobTitle,
          company_background: profileData.company,
          bio: profileData.bio,
          photo_url: profileData.photoUrl || null,
          mentor_type: profileData.mentorType,
          primary_expertise: profileData.mentorType === 'Domain-Specific' ? profileData.primaryExpertise : '',
          sme_specialization: profileData.smeSpecialization,
          industries: profileData.industries,
          skills: profileData.skills,
          years_of_experience: profileData.yearsExp,
          qualifications: profileData.qualifications,
          experience: cleanedExperience,
          education: cleanedEducation,
          certifications: cleanedCerts,
          languages: profileData.languages,
          mentorship_types: profileData.mentorshipTypes,
          pricing: { is_paid: profileData.isPaid, rate: rateNum, currency: 'USD' },
          linkedin_url: profileData.linkedin.trim(),
          github_url: profileData.github.trim(),
          portfolio_url: profileData.portfolio.trim(),
          website: profileData.website.trim(),
          expertise_areas: profileData.expertiseChips,
        },
        'Profile saved successfully'
      );
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const checklist = [
    { label: 'Profile Photo', done: Boolean(profileData.photoUrl) },
    { label: 'Basic Info (Name, Phone & Title)', done: Boolean(profileData.name && profileData.phone.trim() && profileData.jobTitle) },
    { label: 'Industries & Skills', done: profileData.industries.length > 0 && profileData.skills.length > 0 },
    { label: 'Experience, Education & Certs', done: profileData.experience.length > 0 || profileData.education.length > 0 || Boolean(profileData.qualifications.trim()) },
    { label: 'Mentorship Types & Languages', done: profileData.mentorshipTypes.length > 0 && profileData.languages.length > 0 },
    { label: 'Social Links (LinkedIn / GitHub / Portfolio)', done: Boolean(profileData.linkedin || profileData.github || profileData.portfolio) },
    { label: 'Bio (>= 30 characters)', done: profileData.bio.trim().length >= 30 },
  ];
  const completeness = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);
  const availableDays: string[] = Array.isArray(mentorData?.available_days)
    ? mentorData.available_days
    : Object.keys(mentorData?.availability_json?.weekly_grid || {}).filter(
      (d) => Array.isArray(mentorData?.availability_json?.weekly_grid?.[d]) && mentorData.availability_json.weekly_grid[d].length > 0
    );
  const isFounderViewer = ['startup', 'founder'].includes(String(userInfo?.role || '').toLowerCase());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1A2151]">Mentor Profile</h1>
          <p className="text-sm text-slate-500 mt-1">Manage public profile details and incubator SME specializations.</p>
        </div>
        <div className="flex items-center space-x-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-2xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-slate-500" />
            <span>Public preview</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save profile</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1A2151]">Basic Information</h2>
            <div className="flex items-center gap-4 pb-2 border-b border-slate-100">
              <AvatarBadge name={profileData.name || 'Mentor'} src={profileData.photoUrl} size="lg" />
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer inline-flex items-center gap-1.5">
                    {uploadingPhoto && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingPhoto}
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {profileData.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setProfileData((p) => ({ ...p, photoUrl: '' }))}
                      className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded-lg font-medium cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">PNG, JPG or WebP · max 2MB</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={profileData.name}
                  onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  readOnly
                  disabled
                  value={mentorData?.email || userInfo?.email || ''}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Phone (optional country code)</label>
                <input
                  type="tel"
                  value={profileData.phone}
                  onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Job Title</label>
                <input
                  type="text"
                  value={profileData.jobTitle}
                  onChange={(e) => setProfileData({ ...profileData, jobTitle: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Company / Background</label>
                <input
                  type="text"
                  value={profileData.company}
                  onChange={(e) => setProfileData({ ...profileData, company: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">LinkedIn URL</label>
                <input
                  type="url"
                  value={profileData.linkedin}
                  onChange={(e) => setProfileData({ ...profileData, linkedin: e.target.value })}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">GitHub URL</label>
                <input
                  type="url"
                  value={profileData.github}
                  onChange={(e) => setProfileData({ ...profileData, github: e.target.value })}
                  placeholder="https://github.com/..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Portfolio URL</label>
                <input
                  type="url"
                  value={profileData.portfolio}
                  onChange={(e) => setProfileData({ ...profileData, portfolio: e.target.value })}
                  placeholder="https://..."
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1A2151]">Domain Expertise</h2>

            <div className="text-xs space-y-2">
              <label className="block font-medium text-slate-700">Mentor Type</label>
              <div className="flex items-center gap-3">
                {(['General', 'Domain-Specific'] as const).map((mt) => (
                  <label
                    key={mt}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer ${profileData.mentorType === mt
                        ? 'bg-blue-50 border-blue-200 text-[#2563EB] font-medium'
                        : 'bg-white border-slate-200 text-slate-600'
                      }`}
                  >
                    <input
                      type="radio"
                      name="mentorType"
                      checked={profileData.mentorType === mt}
                      onChange={() => setProfileData({ ...profileData, mentorType: mt })}
                      className="accent-[#2563EB]"
                    />
                    <span>{mt}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {profileData.mentorType === 'Domain-Specific' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Primary Domain</label>
                  <input
                    type="text"
                    value={profileData.primaryExpertise}
                    onChange={(e) => setProfileData({ ...profileData, primaryExpertise: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">SME Specialization</label>
                <input
                  type="text"
                  value={profileData.smeSpecialization}
                  onChange={(e) => setProfileData({ ...profileData, smeSpecialization: e.target.value })}
                  placeholder="e.g. B2B GTM & Pricing"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Industry Experience */}
            <div className="text-xs space-y-2 pt-2 border-t border-slate-100">
              <label className="block font-medium text-slate-700">Industry Experience</label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...INDUSTRY_OPTIONS, ...profileData.industries])).map((ind) => {
                  const active = profileData.industries.includes(ind);
                  return (
                    <button
                      key={ind}
                      type="button"
                      onClick={() =>
                        setProfileData((p) => ({
                          ...p,
                          industries: active ? p.industries.filter((x: string) => x !== ind) : [...p.industries, ind],
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${active
                          ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      {ind}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1 max-w-xs">
                <input
                  type="text"
                  value={customIndustry}
                  onChange={(e) => setCustomIndustry(e.target.value)}
                  placeholder="Other industry..."
                  className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = customIndustry.trim();
                    if (v && !profileData.industries.includes(v)) {
                      setProfileData((p) => ({ ...p, industries: [...p.industries, v] }));
                      setCustomIndustry('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Skills (searchable, max 15) */}
            <div className="text-xs space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="block font-medium text-slate-700">Skills</label>
                <span className="text-[11px] text-slate-400">{profileData.skills.length}/15</span>
              </div>
              <div className="flex gap-2 max-w-sm">
                <input
                  type="text"
                  value={skillSearch}
                  onChange={(e) => setSkillSearch(e.target.value)}
                  placeholder="Search or add custom skill..."
                  className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                {skillSearch.trim() && !profileData.skills.includes(skillSearch.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      const v = skillSearch.trim();
                      if (profileData.skills.length >= 15) {
                        onToast?.('Maximum 15 skills allowed', 'error');
                        return;
                      }
                      setProfileData((p) => ({ ...p, skills: [...p.skills, v] }));
                      setSkillSearch('');
                    }}
                    className="px-3 py-1.5 bg-blue-50 text-[#2563EB] hover:bg-blue-100 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    + Add
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...SKILL_OPTIONS, ...profileData.skills]))
                  .filter((s) => !skillSearch.trim() || s.toLowerCase().includes(skillSearch.toLowerCase()))
                  .map((sk) => {
                    const active = profileData.skills.includes(sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => {
                          if (!active && profileData.skills.length >= 15) {
                            onToast?.('Maximum 15 skills allowed', 'error');
                            return;
                          }
                          setProfileData((p) => ({
                            ...p,
                            skills: active ? p.skills.filter((x: string) => x !== sk) : [...p.skills, sk],
                          }));
                        }}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${active
                            ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                      >
                        {sk}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="text-xs space-y-2">
              <label className="block font-medium text-slate-700">Expertise Tags</label>
              <div className="flex gap-2 flex-wrap">
                {profileData.expertiseChips.map((chip: string, idx: number) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 border border-blue-200 text-[#2563EB] rounded-md font-medium text-[11px]"
                  >
                    <span>{chip}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProfileData((p) => ({
                          ...p,
                          expertiseChips: p.expertiseChips.filter((_: string, i: number) => i !== idx),
                        }))
                      }
                      className="hover:text-blue-900"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 pt-1 max-w-sm">
                <input
                  type="text"
                  value={newChip}
                  onChange={(e) => setNewChip(e.target.value)}
                  placeholder="Add expertise tag..."
                  className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newChip.trim()) {
                      setProfileData((p) => ({
                        ...p,
                        expertiseChips: [...p.expertiseChips, newChip.trim()],
                      }));
                      setNewChip('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-medium text-slate-700"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs space-y-2">
              <label className="block font-medium text-slate-700">Mentorship Types</label>
              <div className="flex flex-wrap gap-2">
                {MENTORSHIP_TYPE_OPTIONS.map((mt) => {
                  const checked = profileData.mentorshipTypes.includes(mt);
                  return (
                    <label
                      key={mt}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${checked
                          ? 'bg-blue-50 border-blue-200 text-[#2563EB] font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setProfileData((p) => ({
                            ...p,
                            mentorshipTypes: checked
                              ? p.mentorshipTypes.filter((x: string) => x !== mt)
                              : [...p.mentorshipTypes, mt],
                          }))
                        }
                        className="accent-[#2563EB]"
                      />
                      <span>{mt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1A2151]">Experience &amp; Qualifications</h2>
              <button
                type="button"
                onClick={() =>
                  setProfileData((p) => ({
                    ...p,
                    experience: [...p.experience, { role: '', company: '', years: '' }],
                  }))
                }
                className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add role</span>
              </button>
            </div>

            {profileData.experience.length === 0 ? (
              <p className="text-slate-400">No experience entries yet. Click &ldquo;Add role&rdquo; to add past roles.</p>
            ) : (
              <div className="space-y-2.5">
                {profileData.experience.map((exp: any, idx: number) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Role / Title"
                      value={exp.role || ''}
                      onChange={(e) =>
                        setProfileData((p) => ({
                          ...p,
                          experience: p.experience.map((r: any, i: number) =>
                            i === idx ? { ...r, role: e.target.value } : r
                          ),
                        }))
                      }
                      className="sm:col-span-5 p-2 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Company"
                      value={exp.company || ''}
                      onChange={(e) =>
                        setProfileData((p) => ({
                          ...p,
                          experience: p.experience.map((r: any, i: number) =>
                            i === idx ? { ...r, company: e.target.value } : r
                          ),
                        }))
                      }
                      className="sm:col-span-4 p-2 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Years"
                      value={exp.years || ''}
                      onChange={(e) =>
                        setProfileData((p) => ({
                          ...p,
                          experience: p.experience.map((r: any, i: number) =>
                            i === idx ? { ...r, years: e.target.value } : r
                          ),
                        }))
                      }
                      className="sm:col-span-2 p-2 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setProfileData((p) => ({
                          ...p,
                          experience: p.experience.filter((_: any, i: number) => i !== idx),
                        }))
                      }
                      aria-label="Remove experience row"
                      className="sm:col-span-1 p-2 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Education (repeatable rows) */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block font-medium text-slate-700">Education</label>
                <button
                  type="button"
                  onClick={() =>
                    setProfileData((p) => ({
                      ...p,
                      education: [...p.education, { qualification: '', institution: '', year: '' }],
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add education</span>
                </button>
              </div>
              {profileData.education.length === 0 ? (
                <p className="text-slate-400">No education entries yet.</p>
              ) : (
                <div className="space-y-2">
                  {profileData.education.map((edu: any, idx: number) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Qualification (e.g. MBA)"
                        value={edu.qualification || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            education: p.education.map((r: any, i: number) =>
                              i === idx ? { ...r, qualification: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-5 p-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Institution"
                        value={edu.institution || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            education: p.education.map((r: any, i: number) =>
                              i === idx ? { ...r, institution: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-4 p-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Year"
                        value={edu.year || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            education: p.education.map((r: any, i: number) =>
                              i === idx ? { ...r, year: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-2 p-2 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProfileData((p) => ({
                            ...p,
                            education: p.education.filter((_: any, i: number) => i !== idx),
                          }))
                        }
                        className="sm:col-span-1 p-2 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Certifications (repeatable rows) */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block font-medium text-slate-700">Certifications</label>
                <button
                  type="button"
                  onClick={() =>
                    setProfileData((p) => ({
                      ...p,
                      certifications: [...p.certifications, { name: '', issuer: '', year: '', url: '' }],
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add certification</span>
                </button>
              </div>
              {profileData.certifications.length === 0 ? (
                <p className="text-slate-400">No certifications added yet.</p>
              ) : (
                <div className="space-y-2">
                  {profileData.certifications.map((cert: any, idx: number) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Certification name"
                        value={cert.name || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            certifications: p.certifications.map((r: any, i: number) =>
                              i === idx ? { ...r, name: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-4 p-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Issuer"
                        value={cert.issuer || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            certifications: p.certifications.map((r: any, i: number) =>
                              i === idx ? { ...r, issuer: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-3 p-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Year"
                        value={cert.year || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            certifications: p.certifications.map((r: any, i: number) =>
                              i === idx ? { ...r, year: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-2 p-2 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="url"
                        placeholder="URL (optional)"
                        value={cert.url || ''}
                        onChange={(e) =>
                          setProfileData((p) => ({
                            ...p,
                            certifications: p.certifications.map((r: any, i: number) =>
                              i === idx ? { ...r, url: e.target.value } : r
                            ),
                          }))
                        }
                        className="sm:col-span-2 p-2 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProfileData((p) => ({
                            ...p,
                            certifications: p.certifications.filter((_: any, i: number) => i !== idx),
                          }))
                        }
                        className="sm:col-span-1 p-2 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-[#1A2151]">Languages</h2>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...LANGUAGE_OPTIONS, ...profileData.languages])).map((lang) => {
                const active = profileData.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() =>
                      setProfileData((p) => ({
                        ...p,
                        languages: active ? p.languages.filter((x: string) => x !== lang) : [...p.languages, lang],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${active
                        ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1 max-w-xs">
              <input
                type="text"
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="Add language..."
                className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const v = customLanguage.trim();
                  if (v && !profileData.languages.includes(v)) {
                    setProfileData((p) => ({ ...p, languages: [...p.languages, v] }));
                    setCustomLanguage('');
                  }
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1A2151]">Mentorship Pricing</h2>
                <p className="text-[11px] text-slate-500">Choose whether your sessions are pro bono or paid.</p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setProfileData((p) => ({ ...p, isPaid: false }))}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${!profileData.isPaid ? 'bg-white text-[#1A2151] shadow-2xs' : 'text-slate-500'
                    }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  onClick={() => setProfileData((p) => ({ ...p, isPaid: true }))}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${profileData.isPaid ? 'bg-white text-[#1A2151] shadow-2xs' : 'text-slate-500'
                    }`}
                >
                  Paid
                </button>
              </div>
            </div>

            {profileData.isPaid && (
              <div className="max-w-xs">
                <label className="block font-medium text-slate-700 mb-1">Rate per session (USD)</label>
                <input
                  type="number"
                  min={1}
                  value={profileData.sessionRate}
                  onChange={(e) => setProfileData({ ...profileData, sessionRate: e.target.value })}
                  placeholder="e.g. 100"
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <label className="font-semibold text-[#1A2151] text-base">Bio</label>
              <span className="text-slate-400 text-[11px]">{profileData.bio.length} / 500 characters</span>
            </div>
            <textarea
              maxLength={500}
              value={profileData.bio}
              onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
              className="w-full h-28 p-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-base font-semibold text-[#1A2151]">Change Password</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full p-2 pr-8 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showCurrentPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full p-2 pr-8 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full p-2 pr-8 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400">
                Minimum 8 characters, must differ from current password.
              </span>
              <button
                type="submit"
                disabled={changingPassword}
                className="bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {changingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Profile Completeness</h3>
            <div className="flex items-center space-x-3">
              <div className="w-14 h-14 rounded-full border-4 border-[#2563EB] flex items-center justify-center font-bold text-[#1A2151] text-sm">
                {completeness}%
              </div>
              <p className="text-xs text-slate-500">
                {completeness === 100
                  ? 'Ready for tier-1 founder matching.'
                  : 'Complete remaining items to optimize startup matches.'}
              </p>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
              {checklist.map((item, i) => (
                <div key={i} className="flex items-center justify-between text-slate-700">
                  <span className={item.done ? 'line-through text-slate-400' : ''}>{item.label}</span>
                  {item.done ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <div className="w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {previewOpen && (
        <div
          onClick={() => setPreviewOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 relative text-xs"
          >
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100">
              <AvatarBadge name={profileData.name || 'Mentor'} src={profileData.photoUrl} size="lg" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-bold text-[#1A2151]">{profileData.name || 'Mentor'}</h3>
                  {mentorData?.is_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                      <ShieldCheck className="w-3 h-3" />
                      Verified mentor
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                    {profileData.isPaid && profileData.sessionRate
                      ? `$${Number(profileData.sessionRate).toLocaleString()} / session`
                      : 'Free'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {[profileData.jobTitle, profileData.company, profileData.mentorType].filter(Boolean).join(' · ') || 'Mentor'}
                  {profileData.phone ? ` · ${profileData.phone}` : ''}
                </p>
                <div className="flex items-center gap-3 flex-wrap pt-1">
                  {profileData.linkedin && (
                    <a href={profileData.linkedin} target="_blank" rel="noreferrer" className="text-[#2563EB] hover:underline font-medium">
                      LinkedIn
                    </a>
                  )}
                  {profileData.github && (
                    <a href={profileData.github} target="_blank" rel="noreferrer" className="text-[#2563EB] hover:underline font-medium">
                      GitHub
                    </a>
                  )}
                  {profileData.portfolio && (
                    <a href={profileData.portfolio} target="_blank" rel="noreferrer" className="text-[#2563EB] hover:underline font-medium">
                      Portfolio
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* System Metrics */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <div className="text-base font-bold text-[#1A2151] inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>{stats?.avgRating > 0 ? stats.avgRating : '—'}</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {stats?.ratingCount || 0} {stats?.ratingCount === 1 ? 'review' : 'reviews'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <div className="text-base font-bold text-[#1A2151] tabular-nums">{stats?.activeStartups ?? 0}</div>
                <p className="text-[10px] text-slate-500 mt-0.5">Startups mentored</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <div className="text-base font-bold text-[#1A2151] tabular-nums">{stats?.completedSessions ?? 0}</div>
                <p className="text-[10px] text-slate-500 mt-0.5">Sessions completed</p>
              </div>
            </div>

            {/* About */}
            <div>
              <h4 className="font-semibold text-[#1A2151] mb-1">About</h4>
              <p className="text-slate-600 bg-slate-50 p-3 rounded-xl leading-relaxed">
                {profileData.bio || 'No bio added yet.'}
              </p>
            </div>

            {/* Expertise & Mentorship Types */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="font-semibold text-[#1A2151] mb-1.5">Expertise</h4>
                {profileData.expertiseChips.length === 0 ? (
                  <p className="text-slate-400">No expertise tags listed.</p>
                ) : (
                  <div className="flex gap-1.5 flex-wrap">
                    {profileData.expertiseChips.map((c: string, i: number) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#2563EB] text-[10px] font-medium"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-[#1A2151] mb-1.5">Mentorship Types</h4>
                {profileData.mentorshipTypes.length === 0 ? (
                  <p className="text-slate-400">No mentorship types selected.</p>
                ) : (
                  <div className="flex gap-1.5 flex-wrap">
                    {profileData.mentorshipTypes.map((mt: string) => (
                      <span
                        key={mt}
                        className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium"
                      >
                        {mt}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Industries, Skills & Languages */}
            {(profileData.industries.length > 0 || profileData.skills.length > 0 || profileData.languages.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <h4 className="font-semibold text-[#1A2151] mb-1.5">Industries</h4>
                  <div className="flex gap-1.5 flex-wrap">
                    {profileData.industries.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      profileData.industries.map((ind: string) => (
                        <span key={ind} className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-medium">
                          {ind}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-[#1A2151] mb-1.5">Skills</h4>
                  <div className="flex gap-1.5 flex-wrap">
                    {profileData.skills.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      profileData.skills.map((sk: string) => (
                        <span key={sk} className="px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-medium">
                          {sk}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-[#1A2151] mb-1.5">Languages</h4>
                  <div className="flex gap-1.5 flex-wrap">
                    {profileData.languages.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      profileData.languages.map((lang: string) => (
                        <span key={lang} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {lang}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Experience, Education & Certifications */}
            <div>
              <h4 className="font-semibold text-[#1A2151] mb-1.5">Experience, Education &amp; Certifications</h4>
              {profileData.experience.length === 0 &&
                profileData.education.length === 0 &&
                profileData.certifications.length === 0 ? (
                <p className="text-slate-400">No experience or education details added yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {profileData.experience.map((exp: any, i: number) => (
                    <div key={`e-${i}`} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-medium text-slate-800">
                        {[exp.role, exp.company].filter(Boolean).join(' at ')}
                      </span>
                      {exp.years && <span className="text-slate-500">{exp.years}</span>}
                    </div>
                  ))}
                  {profileData.education.map((edu: any, i: number) => (
                    <div key={`ed-${i}`} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-medium text-slate-800">
                        {[edu.qualification, edu.institution].filter(Boolean).join(' · ')}
                      </span>
                      {edu.year && <span className="text-slate-500">{edu.year}</span>}
                    </div>
                  ))}
                  {profileData.certifications.map((cert: any, i: number) => (
                    <div key={`c-${i}`} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-medium text-slate-800">
                        {[cert.name, cert.issuer].filter(Boolean).join(' · ')}
                      </span>
                      <div className="flex items-center gap-2">
                        {cert.year && <span className="text-slate-500">{cert.year}</span>}
                        {cert.url && (
                          <a href={cert.url} target="_blank" rel="noreferrer" className="text-[#2563EB] hover:underline">
                            Link
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Availability Summary & Reviews */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="font-semibold text-[#1A2151] mb-1.5">Availability Summary</h4>
                {availableDays.length === 0 ? (
                  <p className="text-slate-400">No available days configured yet.</p>
                ) : (
                  <div className="flex gap-1.5 flex-wrap">
                    {availableDays.map((day) => (
                      <span
                        key={day}
                        className="px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#2563EB] text-[11px] font-semibold"
                      >
                        {day}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="font-semibold text-[#1A2151] mb-1.5">Recent Reviews</h4>
                {feedbackList.length === 0 ? (
                  <p className="text-slate-400">No reviews yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {feedbackList.slice(0, 2).map((fb: any) => (
                      <div key={fb.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800">{fb.startupName}</span>
                          <span className="text-amber-600 font-bold">{fb.rating || 5}.0 ★</span>
                        </div>
                        {fb.comment && <p className="text-slate-600 line-clamp-2 mt-0.5">{fb.comment}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2">
              {isFounderViewer && (
                <Link
                  href="/startup/dashboard"
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold text-center"
                >
                  Book Session
                </Link>
              )}
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="flex-1 py-2 bg-[#2563EB] text-white rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Close preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
