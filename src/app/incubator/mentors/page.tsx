'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  makeIncubatorCacheKey,
  readIncubatorCache,
  useIncubatorCachedFetch,
  useIncubatorHydrated,
} from '@/frontend/lib/incubatorCache';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  Plus,
  Search,
  Star,
  Calendar,
  X,
  Edit3,
  CalendarDays,
  ToggleLeft,
  ToggleRight,
  Link2,
  CheckCircle2,
  CalendarSync,
  Mail,
  RefreshCw,
  Menu,
  Check,
  AlertCircle,
  Clock,
  Layers,
} from 'lucide-react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { useAuth } from '@/frontend/context/AuthContext';
import { Sidebar } from '@/frontend/components/layouts/Sidebar';
import { IncubatorTopBar } from '@/frontend/components/incubator/IncubatorTopBar';
import { MentorProfileDrawer } from '@/frontend/components/incubator/MentorProfileDrawer';
import { apiClient } from '@/services/apiClient';
import { DayAvailability, DayKey, HoursSummary } from '@/shared/mentorAvailability';

export interface MentorExpertise {
  name: string;
  type: 'blue' | 'purple' | 'emerald' | 'slate' | 'amber';
}

export interface MentorItem {
  id: string;
  name: string;
  role: string;
  company: string;
  handle: string;
  email: string;
  avatar: string;
  mentorType?: 'General' | 'SME' | string;
  primaryExpertise?: string;
  specializationDetails?: string;
  expertise: MentorExpertise[];
  rating: number;
  reviewsCount: number;
  sessions: string;
  sessionsCount: number;
  availability: string;
  availStatus: 'Available' | 'Booked' | 'Deactivated';
  matchedCount: number;
  matchedStartups: string[];
  maxHoursPerMonth?: number;
  monthlyTargetHours?: number;
  weeklyTargetHours?: number;
  weeklySummary?: HoursSummary;
  monthlySummary?: HoursSummary;
  bio?: string;
  timezone?: string;
  sessionDuration?: number;
  bufferMinutes?: number;
  weeklyRanges?: Partial<Record<DayKey, DayAvailability>>;
  upcomingSessions?: Array<{ id: string; date: string; startTime: string; endTime?: string; title?: string; status: string }>;
  reviews?: Array<{ rating: number; comment?: string; date?: string }>;
  linkedinUrl?: string;
  active: boolean;
}

function MentorAvatar({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const initials = (name || 'M')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  if (!cleanSrc || failed) {
    return (
      <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-slate-200 flex items-center justify-center text-[11px] font-semibold shrink-0">
        {initials}
      </div>
    );
  }

  return (
    <img
      className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
      src={cleanSrc}
      alt={name}
      onError={() => setFailed(true)}
    />
  );
}

export default function MentorsHubPage() {
  const router = useRouter();
  const { logout, user } = useAuth();

  // Layout State
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const cacheUserId = (user as any)?.id;
  const cacheOrgId =
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null) ||
    '';
  const hydrated = useIncubatorHydrated();
  const cachedMentorsPayload = useMemo(
    () =>
      hydrated && cacheUserId && cacheOrgId
        ? readIncubatorCache<{ mentors: MentorItem[]; orgStats: any }>(
            makeIncubatorCacheKey(cacheUserId, cacheOrgId, 'mentors_v2')
          )
        : null,
    [hydrated, cacheUserId, cacheOrgId]
  );

  // Data State
  const [mentors, setMentors] = useState<MentorItem[]>(cachedMentorsPayload?.data?.mentors || []);
  const [orgStats, setOrgStats] = useState(
    cachedMentorsPayload?.data?.orgStats || {
      completedHours: 0,
      completedSessionsCount: 0,
      avgFounderRating: 0,
      totalReviews: 0,
      matchedStartupsCount: 0,
      totalStartupsCount: 0,
      matchVelocityPct: 0,
    }
  );
  const [isLoading, setIsLoading] = useState(!cachedMentorsPayload);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filters & Search
  const [currentFilter, setCurrentFilter] = useState<'all' | 'Available' | 'Booked' | 'Deactivated'>('all');
  const [mentorTypeFilter, setMentorTypeFilter] = useState<'ALL' | 'General' | 'SME'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Drawer State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMatchDrawerOpen, setIsMatchDrawerOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [drawerMentor, setDrawerMentor] = useState<MentorItem | null>(null);
  const [selectedMentor, setSelectedMentor] = useState<MentorItem | null>(null);

  // Add Mentor Form State
  const [addForm, setAddForm] = useState({
    email: '',
    role: '',
    company: '',
    mentorType: 'General' as 'General' | 'SME',
    primaryExpertise: '',
    specializationDetails: '',
    selectedExpertise: [] as string[],
    maxHours: 6,
    linkedin: '',
  });

  // Edit Mentor Form State
  const [editForm, setEditForm] = useState({
    id: '',
    name: '',
    role: '',
    company: '',
    email: '',
    mentorType: 'General' as 'General' | 'SME',
    primaryExpertise: '',
    specializationDetails: '',
    selectedExpertise: [] as string[],
    maxHours: 6,
    linkedin: '',
  });

  // Available Expertise Options
  const EXPERTISE_OPTIONS = ['Product', 'Marketing', 'Fundraising', 'Tech', 'Operations', 'Legal', 'HR', 'Finance', 'Pitching', 'AI/ML'];

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch Mentors from Backend API (cached locally, synced silently in background)
  const loadMentorsPayload = async () => {
    try {
      const res = await apiClient.get('/mentors');
      const apiData = res.data?.data;
      const loadedOrgStats = res.data?.org_stats || orgStats;
      let mappedMentors: MentorItem[] = [];
      if (Array.isArray(apiData)) {
        const mapped: MentorItem[] = apiData.map((item: any, idx: number) => {
          const userName = item.user
            ? item.user.full_name ||
              `${item.user.first_name || ''} ${item.user.last_name || ''}`.trim() ||
              item.user.email?.split('@')[0] ||
              'Mentor'
            : item.name || 'Mentor';
          const userEmail = item.user?.email || item.email || '';
          const userAvatar = item.user?.profile_picture_url || '';

          let expArray: MentorExpertise[] = [];
          if (Array.isArray(item.expertise_areas) && item.expertise_areas.length > 0) {
            expArray = item.expertise_areas.map((tag: any) => ({
              name: String(tag),
              type: 'blue',
            }));
          } else if (item.primary_expertise) {
            expArray = [{ name: item.primary_expertise, type: 'emerald' }];
          }

          const isActive = item.is_active !== undefined ? Boolean(item.is_active) : true;
          const isAvail = item.is_available !== undefined ? Boolean(item.is_available) : true;
          const rawType = item.mentor_type || item.type;
          const resolvedType =
            rawType === 'subject_matter_expert' || rawType === 'sme' || rawType === 'SME' ? 'SME' : 'General';
          const sessionsThisMonth = Number(item.sessions_count || 0);
          const upcomingCount = Number(item.upcoming_count || 0);
          const openSlotsCount = Number(item.open_slots_count || 0);
          const matchedList: string[] = Array.isArray(item.matched_startups) ? item.matched_startups : [];

          return {
            id: item.id || `m-${idx}`,
            name: userName,
            role: item.title || item.job_title || 'Advisor',
            company: item.company || item.company_background || 'Independent',
            handle: `@${userName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
            email: userEmail,
            avatar: userAvatar,
            mentorType: resolvedType,
            primaryExpertise: item.primary_expertise,
            specializationDetails: item.sme_specialization || item.specialization_details,
            expertise: expArray,
            rating: typeof item.average_rating === 'number' ? item.average_rating : 0,
            reviewsCount: Number(item.total_reviews || 0),
            sessions: `${sessionsThisMonth} ${sessionsThisMonth === 1 ? 'session' : 'sessions'} this month (${upcomingCount} upcoming)`,
            sessionsCount: sessionsThisMonth,
            availability: !isActive
              ? 'Account Suspended'
              : !isAvail
              ? 'Unavailable'
              : openSlotsCount > 0
              ? `${openSlotsCount} open slots`
              : 'Available',
            availStatus: !isActive ? 'Deactivated' : isAvail ? 'Available' : 'Booked',
            matchedCount: item.matched_count ?? matchedList.length,
            matchedStartups: matchedList,
            maxHoursPerMonth: item.monthly_target_hours ?? item.max_hours_per_month ?? item.availability_hours_per_month ?? 0,
            monthlyTargetHours: typeof item.monthly_target_hours === 'number' ? item.monthly_target_hours : undefined,
            weeklyTargetHours: typeof item.weekly_target_hours === 'number' ? item.weekly_target_hours : undefined,
            weeklySummary: item.weekly_summary,
            monthlySummary: item.monthly_summary,
            bio: item.bio || '',
            timezone: item.timezone || 'Asia/Kolkata',
            sessionDuration: item.session_duration,
            bufferMinutes: item.buffer_minutes,
            weeklyRanges: item.weekly_ranges || {},
            upcomingSessions: Array.isArray(item.upcoming_sessions) ? item.upcoming_sessions : [],
            reviews: Array.isArray(item.reviews) ? item.reviews : [],
            linkedinUrl: item.linkedin_url || '',
            active: isActive,
          };
        });
        mappedMentors = mapped;
      }
      return { mentors: mappedMentors, orgStats: loadedOrgStats };
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to load mentors.', 'error');
      return {
        mentors: cachedMentorsPayload?.data?.mentors || mentors,
        orgStats: cachedMentorsPayload?.data?.orgStats || orgStats,
      };
    }
  };

  const mentorsSync = useIncubatorCachedFetch({
    userId: cacheUserId,
    orgId: cacheOrgId,
    resource: 'mentors_v2',
    fetcher: loadMentorsPayload,
    onData: (payload) => {
      setMentors(payload.mentors);
      setOrgStats(payload.orgStats);
      setIsLoading(false);
    },
  });

  const fetchMentors = useCallback(() => {
    mentorsSync.refresh();
  }, [mentorsSync.refresh]);

  // Filter & Search Logic
  const filteredMentors = useMemo(() => {
    return mentors.filter((m) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        m.name.toLowerCase().includes(query) ||
        m.company.toLowerCase().includes(query) ||
        m.role.toLowerCase().includes(query) ||
        (m.primaryExpertise && m.primaryExpertise.toLowerCase().includes(query)) ||
        m.expertise.some((e) => e.name.toLowerCase().includes(query));

      const matchesStatus = currentFilter === 'all' || m.availStatus === currentFilter;
      const matchesType =
        mentorTypeFilter === 'ALL' ||
        (mentorTypeFilter === 'SME' ? m.mentorType === 'SME' : m.mentorType !== 'SME');

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [mentors, currentFilter, mentorTypeFilter, searchQuery]);

  // Aggregate Counts for Filter Chips
  const filterCounts = useMemo(() => {
    return {
      all: mentors.length,
      available: mentors.filter((m) => m.availStatus === 'Available').length,
      booked: mentors.filter((m) => m.availStatus === 'Booked').length,
      deactivated: mentors.filter((m) => m.availStatus === 'Deactivated').length,
    };
  }, [mentors]);

  // Tag Color Helper
  const tagColorClass = (type: string) => {
    switch (type) {
      case 'blue':
        return 'bg-indigo-50 text-[#312e81] border-indigo-200';
      case 'purple':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'emerald':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'amber':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  // Toggle Mentor Active Status
  const toggleMentorActive = async (mentor: MentorItem) => {
    const previousState = mentor;
    const updatedActive = !mentor.active;
    const newStatus = updatedActive ? 'Available' : 'Deactivated';
    const newAvailability = updatedActive ? 'Available' : 'Account Suspended';

    // Optimistic UI update
    setMentors((prev) =>
      prev.map((m) =>
        m.id === mentor.id
          ? { ...m, active: updatedActive, availStatus: newStatus, availability: newAvailability }
          : m
      )
    );

    try {
      if (updatedActive) {
        await apiClient.put(`/mentors/${mentor.id}`, { is_active: true, is_available: true });
        showToast(`${mentor.name} activated successfully!`, 'success');
      } else {
        await apiClient.delete(`/mentors/${mentor.id}`);
        showToast(`${mentor.name} deactivated.`, 'info');
      }
      await fetchMentors();
    } catch (err: any) {
      setMentors((prev) => prev.map((m) => (m.id === mentor.id ? previousState : m)));
      showToast(err?.response?.data?.error || `Failed to update status for ${mentor.name}.`, 'error');
    }
  };

  // Open Drawer for Startup Matches
  const openMatchDrawer = (mentor: MentorItem) => {
    setSelectedMentor(mentor);
    setIsMatchDrawerOpen(true);
  };

  // Open Edit Profile Modal
  const openEditModal = (mentor: MentorItem) => {
    setSelectedMentor(mentor);
    setEditForm({
      id: mentor.id,
      name: mentor.name,
      role: mentor.role,
      company: mentor.company,
      email: mentor.email,
      mentorType: (mentor.mentorType === 'SME' ? 'SME' : 'General') as 'General' | 'SME',
      primaryExpertise: mentor.primaryExpertise || mentor.expertise[0]?.name || '',
      specializationDetails: mentor.specializationDetails || '',
      selectedExpertise: mentor.expertise.map((e) => e.name),
      maxHours: mentor.maxHoursPerMonth || 6,
      linkedin: mentor.linkedinUrl || '',
    });
    setIsEditModalOpen(true);
  };

  // Open Schedule Modal
  const openScheduleModal = (mentor: MentorItem) => {
    setSelectedMentor(mentor);
    setIsScheduleModalOpen(true);
  };

  // Submit Add Mentor Form
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const newName = addForm.email.split('@')[0].replace(/\./g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const newMentorItem: MentorItem = {
      id: `mentor_${Date.now()}`,
      name: newName,
      role: addForm.role,
      company: addForm.company,
      handle: `@${newName.toLowerCase().replace(/\s+/g, '_')}`,
      email: addForm.email,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      mentorType: addForm.mentorType,
      primaryExpertise: addForm.primaryExpertise,
      specializationDetails: addForm.specializationDetails,
      expertise: addForm.mentorType === 'SME' && addForm.primaryExpertise
        ? [{ name: addForm.primaryExpertise, type: 'purple' }, ...addForm.selectedExpertise.map((name) => ({ name, type: 'blue' as const }))]
        : addForm.selectedExpertise.map((name) => ({ name, type: 'blue' as const })),
      rating: 5.0,
      reviewsCount: 0,
      sessions: '0 sessions this month',
      sessionsCount: 0,
      availability: '4 open slots',
      availStatus: 'Available',
      matchedCount: 0,
      matchedStartups: [],
      maxHoursPerMonth: addForm.maxHours,
      linkedinUrl: addForm.linkedin,
      active: true,
    };

    try {
      await apiClient.post('/mentors', {
        email: addForm.email,
        title: addForm.role,
        company: addForm.company,
        mentor_type: addForm.mentorType === 'SME' ? 'subject_matter_expert' : 'general',
        primary_expertise: addForm.primaryExpertise,
        specialization_details: addForm.specializationDetails,
        expertise_areas: addForm.selectedExpertise,
        max_hours_per_month: addForm.maxHours,
        linkedin_url: addForm.linkedin,
      });
      showToast('Mentor invitation sent successfully!', 'success');
      await fetchMentors();
      setIsAddModalOpen(false);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to add mentor.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Edit Mentor Form
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await apiClient.put(`/mentors/${editForm.id}`, {
        title: editForm.role,
        company: editForm.company,
        mentor_type: editForm.mentorType === 'SME' ? 'subject_matter_expert' : 'general',
        primary_expertise: editForm.primaryExpertise,
        specialization_details: editForm.specializationDetails,
        expertise_areas: editForm.selectedExpertise,
        max_hours_per_month: editForm.maxHours,
        linkedin_url: editForm.linkedin,
      });
      showToast('Mentor profile updated successfully!', 'success');
      await fetchMentors();
      setIsEditModalOpen(false);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to update mentor profile.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calendar Sync Trigger
  const triggerCalendarSync = () => {
    showToast('Calendar sync initiated with Google Workspace & Outlook 365!', 'success');
  };

  return (
    <ProtectedRoute>
      <div className="flex h-screen bg-slate-50 overflow-hidden text-slate-800 font-sans antialiased">
        {/* Toast Notification */}
        {toastMessage && (
          <div
            className={`fixed bottom-5 right-5 z-[120] px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3 ${
              toastMessage.type === 'success'
                ? 'bg-slate-900 text-white border-slate-800'
                : toastMessage.type === 'error'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-white text-slate-800 border-slate-200'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : toastMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-500" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#312e81]" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Global Sidebar Component */}
        <Sidebar
          mobileOpen={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
          onLogout={async () => {
            await logout();
            router.push('/login');
          }}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 min-w-0">
          {/* Top Bar */}
          <IncubatorTopBar
            breadcrumbs={[{ label: 'Mentors' }]}
            onOpenMobileSidebar={() => setSidebarOpen(true)}
          />

          {/* Main Content Container */}
          <main className="flex-1 overflow-y-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">
                  Mentors
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Manage advisor availability, match startups with industry experts, and track performance.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setIsAddModalOpen(true)}
                  className="bg-[#312e81] hover:bg-[#1e1b4b] text-white px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add mentor</span>
                </button>
              </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
                <div className="text-xs font-normal text-slate-500">Active advisors</div>
                <div className="text-xl font-semibold text-slate-900 mt-1">{filterCounts.available} available</div>
                <div className="text-xs text-slate-500 mt-0.5">Open for booking this week</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
                <div className="text-xs font-normal text-slate-500">Sessions conducted</div>
                <div className="text-xl font-semibold text-slate-900 mt-1">
                  {orgStats.completedSessionsCount || mentors.reduce((acc, m) => acc + (m.sessionsCount || 0), 0)}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{orgStats.completedHours} completed hours</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
                <div className="text-xs font-normal text-slate-500">Avg founder rating</div>
                <div className="text-xl font-semibold text-slate-900 mt-1">
                  {orgStats.avgFounderRating > 0 ? `${orgStats.avgFounderRating.toFixed(1)} / 5.0` : '—'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Across {orgStats.totalReviews} {orgStats.totalReviews === 1 ? 'review' : 'reviews'}
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
                <div className="text-xs font-normal text-slate-500">Match velocity</div>
                <div className="text-xl font-semibold text-slate-900 mt-1">{orgStats.matchVelocityPct}%</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {orgStats.matchedStartupsCount} / {orgStats.totalStartupsCount} startups paired
                </div>
              </div>
            </div>

            {/* Filter Chips & Search Bar */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              {/* Filter Chips & Type Dropdown */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 flex-wrap">
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  <span className="text-xs font-medium text-slate-500">Type:</span>
                  <select
                    value={mentorTypeFilter}
                    onChange={(e) => setMentorTypeFilter(e.target.value as 'ALL' | 'General' | 'SME')}
                    className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All types</option>
                    <option value="General">General</option>
                    <option value="SME">SME</option>
                  </select>
                </div>

                <button
                  onClick={() => setCurrentFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    currentFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>All</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                    currentFilter === 'all' ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {filterCounts.all}
                  </span>
                </button>

                <button
                  onClick={() => setCurrentFilter('Available')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    currentFilter === 'Available'
                      ? 'bg-[#312e81] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Available</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                    currentFilter === 'Available' ? 'bg-[#1e1b4b] text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {filterCounts.available}
                  </span>
                </button>

                <button
                  onClick={() => setCurrentFilter('Booked')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    currentFilter === 'Booked'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span>Fully booked</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                    currentFilter === 'Booked' ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {filterCounts.booked}
                  </span>
                </button>

                <button
                  onClick={() => setCurrentFilter('Deactivated')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    currentFilter === 'Deactivated'
                      ? 'bg-slate-700 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>Deactivated</span>
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                    currentFilter === 'Deactivated' ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {filterCounts.deactivated}
                  </span>
                </button>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, company, or domain..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#312e81] shadow-2xs transition"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Skeleton Loading State (CLS < 0.1) */}
            {isLoading && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden p-6 space-y-4 animate-pulse">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0 gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-200" />
                      <div className="space-y-1.5">
                        <div className="w-32 h-4 bg-slate-200 rounded" />
                        <div className="w-44 h-3 bg-slate-100 rounded" />
                      </div>
                    </div>
                    <div className="hidden sm:flex gap-1.5">
                      <div className="w-16 h-5 bg-slate-200 rounded-md" />
                      <div className="w-16 h-5 bg-slate-200 rounded-md" />
                    </div>
                    <div className="w-16 h-4 bg-slate-200 rounded" />
                    <div className="w-24 h-6 bg-slate-200 rounded-full" />
                    <div className="w-24 h-6 bg-slate-200 rounded-lg" />
                  </div>
                ))}
              </div>
            )}

            {/* Empty State */}
            {!isLoading && filteredMentors.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-14 text-center max-w-md mx-auto my-8 shadow-xs">
                <div className="w-14 h-14 bg-indigo-50 text-[#312e81] rounded-2xl flex items-center justify-center mx-auto mb-4 border border-indigo-100/80 shadow-2xs">
                  <Search className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1.5">No mentors found</h3>
                <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                  No advisors match your search query &ldquo;{searchQuery}&rdquo; under the &ldquo;{currentFilter}&rdquo; filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentFilter('all');
                    setMentorTypeFilter('ALL');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#312e81] hover:bg-[#1e1b4b] text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#312e81] focus-visible:outline-none"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Clear All Filters</span>
                </button>
              </div>
            )}

            {/* Table */}
            {!isLoading && filteredMentors.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                      <tr>
                        <th className="py-3 px-4 w-[28%]">Name &amp; organization</th>
                        <th className="py-3 px-3 whitespace-nowrap">Type</th>
                        <th className="py-3 px-3 w-[18%]">Expertise</th>
                        <th className="py-3 px-3 whitespace-nowrap">Rating</th>
                        <th className="py-3 px-3 whitespace-nowrap">Sessions</th>
                        <th className="py-3 px-3 whitespace-nowrap">Availability</th>
                        <th className="py-3 px-3 whitespace-nowrap">Matched</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMentors.map((m) => (
                        <tr
                          key={m.id}
                          onClick={() => setDrawerMentor(m)}
                          className={`hover:bg-indigo-50/40 transition cursor-pointer align-middle ${
                            !m.active ? 'opacity-60 bg-slate-50/40' : ''
                          }`}
                        >
                          {/* Name & Org */}
                          <td className="py-3 px-4">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <MentorAvatar src={m.avatar} name={m.name} />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 flex items-center gap-1.5 min-w-0">
                                  <span className="truncate">{m.name}</span>
                                  {m.active && <CheckCircle2 className="w-3.5 h-3.5 text-[#312e81] shrink-0" />}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {m.role} @ <span className="text-slate-700">{m.company}</span>
                                </div>
                                {m.bio && (
                                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                                    {m.bio}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Mentor Type Column Badge */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center text-[11px] px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-600 border border-slate-200/80">
                              {m.mentorType === 'SME' ? 'SME' : 'General'}
                            </span>
                          </td>

                          {/* Expertise Tags */}
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {m.expertise.slice(0, 3).map((e, idx) => (
                                <span
                                  key={idx}
                                  className={`${tagColorClass(
                                    e.type
                                  )} border text-[10px] px-1.5 py-0.5 rounded-md font-medium whitespace-nowrap`}
                                >
                                  {e.name}
                                </span>
                              ))}
                              {m.expertise.length > 3 && (
                                <span className="border border-slate-200 bg-slate-50 text-slate-500 text-[10px] px-1.5 py-0.5 rounded-md font-medium whitespace-nowrap">
                                  +{m.expertise.length - 3}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Performance Rating */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div
                              className="flex items-center gap-1 font-medium text-slate-800"
                              title="Average based on post-session startup reviews"
                            >
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                              <span>{m.rating}</span>
                              <span className="text-[10px] text-slate-400 font-normal">({m.reviewsCount})</span>
                            </div>
                          </td>

                          {/* Sessions */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium px-2 py-0.5 rounded-md">
                              <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
                              <span>{m.sessions}</span>
                            </span>
                          </td>

                          {/* Weekly Availability */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            {m.availStatus === 'Available' ? (
                              <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium px-2 py-0.5 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                {m.availability}
                              </span>
                            ) : m.availStatus === 'Booked' ? (
                              <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-medium px-2 py-0.5 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                {m.availability}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-medium px-2 py-0.5 rounded-full">
                                {m.availability}
                              </span>
                            )}
                          </td>

                          {/* Match Status Button */}
                          <td className="py-3 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => openMatchDrawer(m)}
                              className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-medium px-2 py-1 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{m.matchedCount} {m.matchedCount === 1 ? 'startup' : 'startups'}</span>
                            </button>
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => openEditModal(m)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                                title="Edit Profile"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => openScheduleModal(m)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                                title="Calendar Slots"
                              >
                                <CalendarDays className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => toggleMentorActive(m)}
                                className={`p-1.5 ${
                                  m.active ? 'text-emerald-600 hover:text-emerald-700' : 'text-slate-300 hover:text-slate-500'
                                } hover:bg-slate-100 rounded-lg transition cursor-pointer`}
                                title={m.active ? 'Deactivate Mentor' : 'Activate Mentor'}
                              >
                                {m.active ? (
                                  <ToggleRight className="w-5 h-5" />
                                ) : (
                                  <ToggleLeft className="w-5 h-5" />
                                )}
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
          </main>
        </div>
      </div>

      {/* Onboard Mentor Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Onboard Mentor to Accelerator</h3>
                <p className="text-xs text-slate-500">Link an existing platform user or invite an external advisor.</p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4 text-xs">
              {/* 1. Platform Account Search */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  1. Select Platform User Account
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    placeholder="Search user by email or name..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white transition"
                  />
                </div>
              </div>

              {/* 2. Title & Company */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Professional Title
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.role}
                    onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                    placeholder="e.g. VP of Product"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Company Affiliation
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.company}
                    onChange={(e) => setAddForm({ ...addForm, company: e.target.value })}
                    placeholder="e.g. Stripe"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
              </div>

              {/* 2. Mentor Type Radio Buttons */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  2. Mentor Classification *
                </label>
                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                    <input
                      type="radio"
                      name="add_mentor_type"
                      checked={addForm.mentorType === 'General'}
                      onChange={() => setAddForm({ ...addForm, mentorType: 'General' })}
                      className="text-[#312e81] focus:ring-[#312e81] w-4 h-4 cursor-pointer"
                    />
                    <span>General Mentor</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                    <input
                      type="radio"
                      name="add_mentor_type"
                      checked={addForm.mentorType === 'SME'}
                      onChange={() =>
                        setAddForm((prev) => ({
                          ...prev,
                          mentorType: 'SME',
                          primaryExpertise: prev.primaryExpertise || 'Product Development',
                        }))
                      }
                      className="text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                    />
                    <span>Subject Matter Expert (SME)</span>
                  </label>
                </div>
              </div>

              {/* 3. Conditional Fields based on Mentor Type */}
              {addForm.mentorType === 'General' ? (
                /* General Mentor: Expertise Areas Checkboxes */
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    3. Expertise Areas (Checkboxes)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {['Product', 'Marketing', 'Fundraising', 'Tech', 'Operations', 'Legal', 'HR', 'Finance'].map((area) => {
                      const isChecked = addForm.selectedExpertise.includes(area);
                      return (
                        <label
                          key={area}
                          className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition ${
                            isChecked
                              ? 'bg-indigo-50 border-indigo-300 text-[#1e1b4b] font-semibold'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAddForm((prev) => ({
                                  ...prev,
                                  selectedExpertise: [...prev.selectedExpertise, area],
                                }));
                              } else {
                                setAddForm((prev) => ({
                                  ...prev,
                                  selectedExpertise: prev.selectedExpertise.filter((a) => a !== area),
                                }));
                              }
                            }}
                            className="rounded border-slate-300 text-[#312e81] focus:ring-[#312e81]"
                          />
                          <span>{area}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* SME Mentor: Primary Expertise Dropdown & Specialization Details */
                <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-emerald-900 mb-1">
                      Primary Expertise (Single Select) *
                    </label>
                    <select
                      value={addForm.primaryExpertise}
                      onChange={(e) => setAddForm({ ...addForm, primaryExpertise: e.target.value })}
                      className="w-full bg-white border border-emerald-300 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    >
                      {[
                        'Product Development',
                        'Fundraising',
                        'Go-to-Market',
                        'Operations',
                        'Tech Leadership',
                        'Legal',
                        'Finance',
                        'HR',
                      ].map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-emerald-900 mb-1">
                      Specialization Details *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={addForm.specializationDetails}
                      onChange={(e) => setAddForm({ ...addForm, specializationDetails: e.target.value })}
                      placeholder="e.g. Seed stage fundraising, Pitch deck expertise, Investor relations"
                      className="w-full bg-white border border-emerald-300 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}

              {/* 4. Max Monthly Hours Slider */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    4. Max Monthly Mentorship Hours
                  </label>
                  <span className="text-xs font-bold text-[#312e81] bg-indigo-50 px-2 py-0.5 rounded-md">
                    {addForm.maxHours} hrs / month
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={addForm.maxHours}
                  onChange={(e) => setAddForm({ ...addForm, maxHours: Number(e.target.value) })}
                  className="w-full accent-[#312e81] cursor-pointer"
                />
              </div>

              {/* 5. Bio & LinkedIn URL */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  5. LinkedIn Profile URL
                </label>
                <input
                  type="url"
                  value={addForm.linkedin}
                  onChange={(e) => setAddForm({ ...addForm, linkedin: e.target.value })}
                  placeholder="https://linkedin.com/in/username"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                />
              </div>

              {/* Footer CTAs */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#312e81] hover:bg-[#1e1b4b] text-white rounded-xl text-xs font-semibold shadow-xs transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Create & Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Mentor Profile Modal */}
      {isEditModalOpen && selectedMentor && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Edit Mentor Profile</h3>
                <p className="text-xs text-slate-500">Update professional details and expertise areas.</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4 text-xs">
              {/* Mentor Type Switcher (General <-> SME) */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mentor Classification
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, mentorType: 'General' }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-center transition cursor-pointer ${
                      editForm.mentorType === 'General'
                        ? 'border-[#312e81] bg-indigo-50 text-[#312e81] ring-2 ring-[#312e81]/20'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    General Mentor
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, mentorType: 'SME' }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold text-center transition cursor-pointer ${
                      editForm.mentorType === 'SME'
                        ? 'border-purple-600 bg-purple-50 text-purple-700 ring-2 ring-purple-500/20'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Subject Matter Expert (SME)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Mentor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Company Affiliation
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.company}
                    onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312e81] focus:bg-white"
                  />
                </div>
              </div>

              {/* SME-Specific Dynamic Fields */}
              {editForm.mentorType === 'SME' && (
                <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200/80 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-purple-900 mb-1">
                      Primary SME Expertise *
                    </label>
                    <input
                      type="text"
                      required={editForm.mentorType === 'SME'}
                      value={editForm.primaryExpertise}
                      onChange={(e) => setEditForm({ ...editForm, primaryExpertise: e.target.value })}
                      placeholder="e.g. FDA Clinical Regulatory, LLM Fine-Tuning, Patent Defense"
                      className="w-full bg-white border border-purple-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-purple-900 mb-1">
                      Specialization Details &amp; Niche
                    </label>
                    <textarea
                      rows={2}
                      value={editForm.specializationDetails}
                      onChange={(e) => setEditForm({ ...editForm, specializationDetails: e.target.value })}
                      placeholder="Specific frameworks, lab protocols, or market jurisdictions..."
                      className="w-full bg-white border border-purple-200 rounded-xl p-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {editForm.mentorType === 'SME' ? 'Secondary / Domain Tags' : 'Expertise Areas'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EXPERTISE_OPTIONS.map((tag) => {
                    const isSelected = editForm.selectedExpertise.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setEditForm((prev) => ({
                            ...prev,
                            selectedExpertise: isSelected
                              ? prev.selectedExpertise.filter((t) => t !== tag)
                              : [...prev.selectedExpertise, tag],
                          }));
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-[#312e81] text-white border-[#312e81]'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Max Monthly Mentorship Hours
                  </label>
                  <span className="text-xs font-bold text-[#312e81] bg-indigo-50 px-2 py-0.5 rounded-md">
                    {editForm.maxHours} hrs / month
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={editForm.maxHours}
                  onChange={(e) => setEditForm({ ...editForm, maxHours: Number(e.target.value) })}
                  className="w-full accent-[#312e81] cursor-pointer"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#312e81] hover:bg-[#1e1b4b] text-white rounded-xl text-xs font-semibold shadow-xs transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Calendar Slots / Availability Modal */}
      {isScheduleModalOpen && selectedMentor && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Weekly Availability Slots</h3>
                <p className="text-xs text-slate-500">{selectedMentor.name} • {selectedMentor.company}</p>
              </div>
              <button
                onClick={() => setIsScheduleModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-between">
                <div>
                  <span className="font-bold text-[#1e1b4b] block">Current Status</span>
                  <span className="text-[#312e81]">{selectedMentor.availability}</span>
                </div>
                <span className="px-2.5 py-1 bg-[#312e81] text-white rounded-lg font-bold text-[10px]">
                  {selectedMentor.availStatus}
                </span>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-500 mb-2">
                  Active Recurring Time Slots ({selectedMentor.timezone || 'Asia/Kolkata'})
                </span>
                <div className="space-y-2">
                  {Object.entries(selectedMentor.weeklyRanges || {}).filter(([, day]) => day?.enabled && Array.isArray(day.ranges) && day.ranges.length > 0).length === 0 ? (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-500">
                      No recurring availability configured yet.
                    </div>
                  ) : (
                    Object.entries(selectedMentor.weeklyRanges || {})
                      .filter(([, day]) => day?.enabled && Array.isArray(day.ranges) && day.ranges.length > 0)
                      .map(([dayKey, day]) => (
                        <div key={dayKey} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200 gap-2">
                          <span className="font-semibold text-slate-800 capitalize">{dayKey}</span>
                          <span className="text-slate-600">
                            {day!.ranges.map((r) => `${r.start} - ${r.end}`).join(', ')}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Match Side-Drawer */}
      {isMatchDrawerOpen && selectedMentor && (
        <div className="fixed inset-0 z-[100] overflow-hidden">
          {/* Backdrop */}
          <div
            onClick={() => setIsMatchDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/20 backdrop-blur-2xs transition-opacity animate-in fade-in"
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10 z-10 pointer-events-auto">
            <aside className="w-96 bg-white border-l border-slate-200 shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-300">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Startup Pairings &amp; History</h3>
                  <p className="text-xs text-slate-500">Pairings: {selectedMentor.name}</p>
                </div>
                <button
                  onClick={() => setIsMatchDrawerOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 flex-1 overflow-y-auto text-xs">
                {selectedMentor.matchedStartups.length === 0 ? (
                  <p className="text-xs text-slate-400">No active startups assigned to this mentor currently.</p>
                ) : (
                  selectedMentor.matchedStartups.map((s, idx) => (
                    <div key={idx} className="p-3 border border-slate-200 rounded-xl bg-slate-50/60 mb-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-800">{s}</span>
                        <span className="text-[10px] bg-indigo-50 text-[#312e81] font-bold px-1.5 py-0.5 rounded">
                          Active Match
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Matched on Cohort Onboarding • 1:1 Bi-Weekly cadence
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                <button
                  onClick={() => setIsMatchDrawerOpen(false)}
                  className="px-3.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-xl text-xs transition"
                >
                  Close Drawer
                </button>
                <Link
                  href="/incubator/startups"
                  className="px-3.5 py-2 bg-[#312e81] hover:bg-[#1e1b4b] text-white font-semibold rounded-xl text-xs transition"
                >
                  Explore Startups
                </Link>
              </div>
            </aside>
          </div>
        </div>
      )}
      {/* Read-only Mentor Profile Drawer */}
      <MentorProfileDrawer mentor={drawerMentor} onClose={() => setDrawerMentor(null)} />
    </ProtectedRoute>
  );
}
