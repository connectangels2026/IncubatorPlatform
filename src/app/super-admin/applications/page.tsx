'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import SuperAdminSidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import {
  Search,
  Download,
  CheckCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  X,
  Eye,
  Check,
  Award,
  AlertTriangle,
  Clock,
  Layers,
  UserCheck,
  Building2,
  RefreshCw,
  Loader2,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import { apiClient } from '@/services/apiClient';
import StartupDashboard from '@/frontend/components/startup-dashboard/StartupDashboard';
import { useStartup } from '@/frontend/hooks/useStartup';

interface ApplicationRecord {
  id: string;
  refId: string;
  startupName: string;
  founderName: string;
  email: string;
  phone?: string;
  program: string;
  feeStatus: string;
  stage: string;
  traction: string;
  status: 'Pending Decision' | 'Admitted' | 'Rejected' | string;
  incubatorName: string;
  submittedTimestamp: string;
  rawRecord: any;
  dossier: {
    phone: string;
    location: string;
    experience: string;
    problem: string;
    solution: string;
    tam: string;
    burn: string;
    revenueModel: string;
    weeklyHours: string;
    mindset: string;
  };
}

interface StartupRecord {
  id: string;
  refId: string;
  startupName: string;
  sector: string;
  founderName: string;
  email: string;
  phone: string;
  incubatorId: string | null;
  incubatorName: string;
  program: string;
  cohort: string;
  stage: string;
  traction: string;
  status: 'Active' | 'Unassigned' | 'Graduated' | 'Inactive';
  joinedDate: string;
  joinedTime: string;
  rawRecord: any;
}

export default function SuperAdminApplicationsPage() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'applications' | 'startups'>('applications');
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [startups, setStartups] = useState<StartupRecord[]>([]);
  const [isLoadingStartups, setIsLoadingStartups] = useState(true);
  const [hasLoadedStartups, setHasLoadedStartups] = useState(false);
  const hasLoadedStartupsRef = useRef(false);
  const [startupSearch, setStartupSearch] = useState('');
  const [startupStatusFilter, setStartupStatusFilter] = useState<string>('ALL');
  const [startupIncubatorFilter, setStartupIncubatorFilter] = useState<string>('ALL');
  const [startupProgramFilter, setStartupProgramFilter] = useState<string>('ALL');
  const [activeStartup, setActiveStartup] = useState<StartupRecord | null>(null);
  const [viewStartup, setViewStartup] = useState<StartupRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [reassignStartup, setReassignStartup] = useState<StartupRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StartupRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedApps, setHasLoadedApps] = useState(false);
  const hasLoadedAppsRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [programFilter, setProgramFilter] = useState<string>('ALL');

  // Modals
  const [dossierModalOpen, setDossierModalOpen] = useState(false);
  const [dossierTab, setDossierTab] = useState<number>(1);
  const [activeApp, setActiveApp] = useState<ApplicationRecord | null>(null);

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [rejectPopupOpen, setRejectPopupOpen] = useState(false);
  const [targetApp, setTargetApp] = useState<ApplicationRecord | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Incubator Assignment State
  const [incubators, setIncubators] = useState<any[]>([]);
  const [incubatorSearch, setIncubatorSearch] = useState('');
  const [selectedIncubatorId, setSelectedIncubatorId] = useState<string | null>(null);
  const [superAdminNotes, setSuperAdminNotes] = useState('');
  const [isLoadingIncubators, setIsLoadingIncubators] = useState(false);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'emerald' | 'rose' | 'cyan' }>({
    show: false,
    message: '',
    type: 'cyan',
  });

  const triggerToast = (message: string, type: 'emerald' | 'rose' | 'cyan' = 'cyan') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type: 'cyan' }), 3500);
  };

  // Map database record to Super Admin application format
  const mapRecord = (r: any): ApplicationRecord => {
    const fd = r.form_data || {};
    const refId = r.id ? r.id.slice(0, 8) : 'APP';
    const startupName =
      fd.startup_name ||
      fd.businessName ||
      fd.oneSentencePitch?.split(' ').slice(0, 3).join(' ') ||
      (r.applicant_name ? `${r.applicant_name}'s Startup` : 'Early Stage Startup');

    const founderName = r.applicant_name || fd.fullName || 'Founder';
    const email = r.applicant_email || fd.email || 'N/A';
    const phone = r.applicant_phone || fd.phone || '+91 98765 43210';
    const program =
      r.application_type === 'pre-incubator'
        ? 'Pre-Incubator Program'
        : r.application_type || 'Platform Program';

    const stage = fd.businessStage || 'Idea Phase';
    const users = fd.currentUsers || 0;
    const paying = fd.payingCustomers || 0;
    const traction = `${users} users • ${paying} paying`;

    let displayStatus = 'Pending Decision';
    if (r.status === 'admitted' || r.super_admin_status === 'approved' || r.status === 'accepted') displayStatus = 'Admitted';
    else if (r.status === 'forwarded' || r.super_admin_status === 'forwarded') displayStatus = 'Forwarded';
    else if (r.status === 'rejected' || r.super_admin_status === 'rejected') displayStatus = 'Rejected';

    const submittedTimestamp = r.created_at
      ? new Date(r.created_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
      : 'Recently';

    const incubatorName =
      r.incubator_name_text ||
      r.incubator_name ||
      r.organization?.name ||
      fd.incubatorName ||
      fd.selected_incubator_name ||
      'General Application';

    return {
      id: r.id,
      refId,
      startupName,
      founderName,
      email,
      phone,
      program,
      feeStatus: '₹6,500 Paid',
      stage,
      traction,
      status: displayStatus,
      incubatorName,
      submittedTimestamp,
      rawRecord: r,
      dossier: {
        phone,
        location: fd.location || 'Mumbai, MH',
        experience:
          fd.previousBusinessHistory ||
          `${fd.professionalStatus || 'Founder'} with ${fd.yearsExperience || 'several'} years experience.`,
        problem: fd.problemStatement || fd.oneSentencePitch || 'Pain point in target workflow.',
        solution: fd.solutionOverview || fd.keyDifferentiation || 'Proprietary solution model.',
        tam: fd.marketSize || '$10 Billion Target Addressable Market',
        burn: fd.monthlyBurnRate ? `$${fd.monthlyBurnRate} / mo` : '₹35,000 / month',
        revenueModel: fd.revenueModel || 'SaaS subscription & revenue share',
        weeklyHours: `${fd.hoursPerWeek || 40} Hours / Week`,
        mindset:
          fd.activelyAvoiding ||
          fd.biggestUnprovenAssumption ||
          'Fully committed to cohort milestones over the program duration.',
      },
    };
  };

  // Load applications from API
  const fetchApplications = async () => {
    if (!hasLoadedAppsRef.current) {
      setIsLoading(true);
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token ? `Bearer ${session.access_token}` : '';
      const headers: Record<string, string> = { 'x-org-id': 'all' };
      if (token) headers['Authorization'] = token;

      const res = await apiClient.get('/applications?org_id=all&limit=100', { headers });
      const rawList = res.data?.data || [];
      if (Array.isArray(rawList)) {
        setApplications(rawList.map(mapRecord));
      }
    } catch (err: any) {
      console.warn('Super Admin fetch error:', err?.message);
    } finally {
      hasLoadedAppsRef.current = true;
      setHasLoadedApps(true);
      setIsLoading(false);
    }
  };

  // Sync tab with URL query param (?tab=startups)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'startups') setActiveTab('startups');
  }, []);

  const switchTab = (tab: 'applications' | 'startups') => {
    setActiveTab(tab);
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    if (tab === 'startups') params.set('tab', 'startups');
    else params.delete('tab');
    const qs = params.toString();
    router.replace(qs ? `/super-admin/applications?${qs}` : '/super-admin/applications', { scroll: false });
  };

  const mapStartup = (s: any): StartupRecord => {
    const org = Array.isArray(s.organization) ? s.organization[0] : s.organization;
    const rawStatus = String(s.status || '').toLowerCase();
    const hasOrg = Boolean(s.organization_id && org?.name);
    let status: StartupRecord['status'] = 'Active';
    if (rawStatus === 'graduated') status = 'Graduated';
    else if (rawStatus === 'inactive' || rawStatus === 'archived' || rawStatus === 'suspended') status = 'Inactive';
    else if (!hasOrg) status = 'Unassigned';

    const users = Number(s.customer_count ?? s.users_count ?? 0);
    const paying = Number(s.paying_customers ?? 0);
    const dt = s.incubation_start_date || s.created_at;
    return {
      id: String(s.id),
      refId: String(s.id || 'STR').slice(0, 8),
      startupName: s.startup_name || s.name || 'Unnamed Startup',
      sector: s.sector || 'General',
      founderName: s.founder_name || 'Founder',
      email: s.founder_email || s.email || 'N/A',
      phone: s.founder_phone || '',
      incubatorId: s.organization_id || null,
      incubatorName: org?.name || 'Unassigned',
      program: s.program_type || (s.cohort?.toLowerCase().includes('pre') ? 'Pre-Incubator Program' : 'Incubator Cohort'),
      cohort: s.cohort || '—',
      stage: s.stage || 'Idea Phase',
      traction: `${users} users · ${paying} paying`,
      status,
      joinedDate: dt
        ? new Date(dt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '—',
      joinedTime: dt
        ? new Date(dt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        : '',
      rawRecord: s,
    };
  };

  const fetchStartups = async () => {
    if (!hasLoadedStartupsRef.current) {
      setIsLoadingStartups(true);
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
      const res = await fetch('/api/v1/super-admin/startups', { headers });
      const json = await res.json();
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setStartups(json.data.map(mapStartup));
      }
    } catch (err: any) {
      console.warn('Super Admin startups fetch error:', err?.message);
    } finally {
      hasLoadedStartupsRef.current = true;
      setHasLoadedStartups(true);
      setIsLoadingStartups(false);
    }
  };

  useEffect(() => {
    fetchApplications();
    fetchStartups();

    // Subscribe to live database updates
    const channel = supabase
      .channel('superadmin-applications-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'applications' },
        () => {
          fetchApplications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // KPI computations
  const stats = useMemo(() => {
    const total = applications.length;
    const pending = applications.filter((a) => a.status === 'Pending Decision').length;
    const forwarded = applications.filter((a) => a.status === 'Forwarded').length;
    const admitted = applications.filter((a) => a.status === 'Admitted').length;
    const rate = total > 0 ? Math.round((admitted / total) * 100) : 0;

    return {
      totalCount: total,
      pendingCount: pending,
      forwardedCount: forwarded,
      admittedCount: admitted,
      acceptanceRate: rate,
    };
  }, [applications]);

  // Startups KPI & Filter computations
  const startupStats = useMemo(() => {
    const total = startups.length;
    const active = startups.filter((s) => s.status === 'Active').length;
    const unassigned = startups.filter((s) => s.status === 'Unassigned').length;
    const graduatedOrInactive = startups.filter((s) => s.status === 'Graduated' || s.status === 'Inactive').length;
    return { total, active, unassigned, graduatedOrInactive };
  }, [startups]);

  const startupIncubatorOptions = useMemo(() => {
    const set = new Set<string>();
    startups.forEach((s) => {
      if (s.incubatorName && s.incubatorName !== 'Unassigned') set.add(s.incubatorName);
    });
    return Array.from(set).sort();
  }, [startups]);

  const filteredStartups = useMemo(() => {
    const q = startupSearch.toLowerCase().trim();
    return startups.filter((s) => {
      const matchesSearch =
        !q ||
        s.startupName.toLowerCase().includes(q) ||
        s.founderName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.incubatorName.toLowerCase().includes(q) ||
        s.refId.toLowerCase().includes(q);
      const matchesStatus = startupStatusFilter === 'ALL' || s.status === startupStatusFilter;
      const matchesIncubator = startupIncubatorFilter === 'ALL' || s.incubatorName === startupIncubatorFilter;
      const matchesProgram =
        startupProgramFilter === 'ALL' ||
        (startupProgramFilter === 'Pre-Incubator Program' && s.program.toLowerCase().includes('pre')) ||
        (startupProgramFilter === 'Incubator Cohort' && !s.program.toLowerCase().includes('pre'));
      return matchesSearch && matchesStatus && matchesIncubator && matchesProgram;
    });
  }, [startups, startupSearch, startupStatusFilter, startupIncubatorFilter, startupProgramFilter]);

  const loadIncubatorsList = async () => {
    if (incubators.length > 0) return;
    setIsLoadingIncubators(true);
    try {
      const res = await fetch('/api/v1/incubators');
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        setIncubators(json.data);
      } else {
        const { data } = await supabase
          .from('organizations')
          .select('id, name, slug, description, logo_url')
          .order('name');
        if (data && data.length > 0) setIncubators(data);
      }
    } catch (e) {
      console.error('Error fetching incubators:', e);
    } finally {
      setIsLoadingIncubators(false);
    }
  };

  const openReassignStartupModal = async (s: StartupRecord) => {
    setReassignStartup(s);
    setTargetApp(null);
    setSelectedIncubatorId(s.incubatorId);
    setIncubatorSearch('');
    setSuperAdminNotes('');
    setAssignModalOpen(true);
    await loadIncubatorsList();
  };

  const confirmStartupReassign = async () => {
    if (!reassignStartup || !selectedIncubatorId || isProcessing) return;
    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
      const res = await fetch('/api/v1/super-admin/startups', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ id: reassignStartup.id, organization_id: selectedIncubatorId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || 'Failed to reassign startup');
      const updated = mapStartup(json.data);
      setStartups((prev) => prev.map((st) => (st.id === updated.id ? updated : st)));
      setAssignModalOpen(false);
      setReassignStartup(null);
      triggerToast(`Reassigned ${updated.startupName} to ${updated.incubatorName}.`, 'emerald');
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to reassign startup', 'rose');
    } finally {
      setIsProcessing(false);
    }
  };

  const confirmArchiveStartup = async () => {
    if (!archiveTarget || isProcessing) return;
    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
      const res = await fetch('/api/v1/super-admin/startups', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ id: archiveTarget.id, status: 'inactive' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || 'Failed to archive startup');
      const updated = mapStartup(json.data);
      setStartups((prev) => prev.map((st) => (st.id === updated.id ? updated : st)));
      triggerToast(`Archived ${updated.startupName}.`, 'emerald');
      setArchiveTarget(null);
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to archive startup', 'rose');
    } finally {
      setIsProcessing(false);
    }
  };

  const exportStartupsCSV = () => {
    if (filteredStartups.length === 0) {
      triggerToast('No startup records to export', 'rose');
      return;
    }
    const headers = ['Ref ID', 'Startup', 'Sector', 'Founder', 'Email', 'Incubator', 'Program', 'Cohort', 'Stage', 'Traction', 'Status', 'Joined Date'];
    const rows = filteredStartups.map((s) => [
      s.refId,
      `"${s.startupName}"`,
      `"${s.sector}"`,
      `"${s.founderName}"`,
      s.email,
      `"${s.incubatorName}"`,
      `"${s.program}"`,
      `"${s.cohort}"`,
      `"${s.stage}"`,
      `"${s.traction}"`,
      s.status,
      `"${s.joinedDate}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `superadmin_startups_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Startups CSV exported successfully!', 'cyan');
  };

  const getStartupStatusBadgeClass = (status: StartupRecord['status']) => {
    switch (status) {
      case 'Active':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
      case 'Unassigned':
        return 'bg-amber-50 text-amber-700 border-amber-200/80';
      case 'Graduated':
        return 'bg-indigo-50 text-[#28227A] border-indigo-200/80';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200/80';
    }
  };

  // Filtered applications list
  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        app.startupName.toLowerCase().includes(q) ||
        app.founderName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.refId.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
      const matchesProgram =
        programFilter === 'ALL' ||
        (programFilter === 'Pre-Incubator Program' && app.program.includes('Pre-Incubator')) ||
        (programFilter === 'Full Incubator Cohort' && !app.program.includes('Pre-Incubator'));

      return matchesSearch && matchesStatus && matchesProgram;
    });
  }, [applications, searchQuery, statusFilter, programFilter]);

  // Reset pagination whenever filters, search, tab, or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    searchQuery,
    statusFilter,
    programFilter,
    startupSearch,
    startupStatusFilter,
    startupIncubatorFilter,
    startupProgramFilter,
    pageSize,
  ]);

  const startupsTotalPages = Math.max(1, Math.ceil(filteredStartups.length / pageSize));
  const safeStartupsPage = Math.min(currentPage, startupsTotalPages);
  const startupsStartIdx = filteredStartups.length === 0 ? 0 : (safeStartupsPage - 1) * pageSize + 1;
  const startupsEndIdx = Math.min(safeStartupsPage * pageSize, filteredStartups.length);
  const paginatedStartups = useMemo(
    () => filteredStartups.slice((safeStartupsPage - 1) * pageSize, safeStartupsPage * pageSize),
    [filteredStartups, safeStartupsPage, pageSize]
  );

  const appsTotalPages = Math.max(1, Math.ceil(filteredApplications.length / pageSize));
  const safeAppsPage = Math.min(currentPage, appsTotalPages);
  const appsStartIdx = filteredApplications.length === 0 ? 0 : (safeAppsPage - 1) * pageSize + 1;
  const appsEndIdx = Math.min(safeAppsPage * pageSize, filteredApplications.length);
  const paginatedApplications = useMemo(
    () => filteredApplications.slice((safeAppsPage - 1) * pageSize, safeAppsPage * pageSize),
    [filteredApplications, safeAppsPage, pageSize]
  );

  // Modal open handlers
  const openDossierModal = (app: ApplicationRecord) => {
    setActiveApp(app);
    setDossierTab(1);
    setDossierModalOpen(true);
  };

  const filteredIncubators = useMemo(() => {
    if (!incubatorSearch.trim()) return incubators;
    const q = incubatorSearch.toLowerCase().trim();
    return incubators.filter(
      (inc) =>
        (inc.name || '').toLowerCase().includes(q) ||
        (inc.description || '').toLowerCase().includes(q) ||
        (inc.slug || '').toLowerCase().includes(q)
    );
  }, [incubators, incubatorSearch]);

  const openRejectPopup = (app: ApplicationRecord) => {
    setTargetApp(app);
    setRejectionReason('');
    setRejectPopupOpen(true);
  };

  const handleReaccept = async (app: ApplicationRecord) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token ? `Bearer ${session.access_token}` : '';
      const headers: Record<string, string> = { 'x-org-id': 'all' };
      if (token) headers['Authorization'] = token;

      await apiClient.put(
        `/applications/${app.id}`,
        {
          action: 'reaccept',
          reaccept_by: 'super_admin',
          status: 'submitted',
          super_admin_status: 'pending',
        },
        { headers }
      );

      setApplications((prev) =>
        prev.map((a) => (a.id === app.id ? { ...a, status: 'Pending Decision' } : a))
      );
      if (activeApp?.id === app.id) {
        setActiveApp((prev) => (prev ? { ...prev, status: 'Pending Decision' } : null));
      }
      triggerToast(`Re-accepted application for ${app.startupName}. Status reset to Pending Decision.`, 'emerald');
    } catch (err: any) {
      triggerToast(err?.response?.data?.error || 'Failed to re-accept application', 'rose');
    } finally {
      setIsProcessing(false);
    }
  };

  const openAssignModal = async (app: ApplicationRecord) => {
    setTargetApp(app);
    setSelectedIncubatorId(null);
    setIncubatorSearch('');
    setSuperAdminNotes('');
    setAssignModalOpen(true);
    if (incubators.length === 0) {
      setIsLoadingIncubators(true);
      try {
        const res = await fetch('/api/v1/incubators');
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setIncubators(json.data);
        } else {
          const { data } = await supabase
            .from('organizations')
            .select('id, name, slug, description, logo_url')
            .order('name');
          if (data && data.length > 0) {
            setIncubators(data);
          }
        }
      } catch (e) {
        console.error('Error fetching incubators:', e);
      } finally {
        setIsLoadingIncubators(false);
      }
    }
  };

  const confirmAssignment = async () => {
    if (!targetApp || !selectedIncubatorId || isProcessing) return;
    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token ? `Bearer ${session.access_token}` : '';
      const headers: Record<string, string> = { 'x-org-id': 'all' };
      if (token) headers['Authorization'] = token;

      const targetInc = incubators.find((i) => i.id === selectedIncubatorId);

      await apiClient.put(
        `/applications/${targetApp.id}`,
        {
          selected_incubator_id: selectedIncubatorId,
          selected_id: selectedIncubatorId,
          status: 'forwarded',
          super_admin_status: 'forwarded',
          super_admin_notes: superAdminNotes?.trim() || null,
          super_admin_reviewed_at: new Date().toISOString(),
          incubator_name_text: targetInc?.name || null,
          reviewer_comments: superAdminNotes?.trim() || `Forwarded to ${targetInc?.name || 'Incubator'} by Super Admin for evaluation`,
        },
        { headers }
      );

      setApplications((prev) =>
        prev.map((a) =>
          a.id === targetApp.id
            ? { ...a, status: 'Forwarded', incubatorName: targetInc?.name || a.incubatorName }
            : a
        )
      );
      setAssignModalOpen(false);
      triggerToast(`Assigned ${targetApp.startupName} to ${targetInc?.name || 'Incubator'}!`, 'emerald');
    } catch (err: any) {
      triggerToast(err?.response?.data?.error || 'Failed to forward application', 'rose');
    } finally {
      setIsProcessing(false);
    }
  };

  const confirmRejection = async () => {
    if (!targetApp || isProcessing) return;
    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token ? `Bearer ${session.access_token}` : '';
      const headers: Record<string, string> = { 'x-org-id': 'all' };
      if (token) headers['Authorization'] = token;

      await apiClient.put(
        `/applications/${targetApp.id}`,
        {
          status: 'rejected',
          super_admin_status: 'rejected',
          reviewer_comments: rejectionReason || 'Application rejected by Super Admin',
        },
        { headers }
      );

      setApplications((prev) =>
        prev.map((a) => (a.id === targetApp.id ? { ...a, status: 'Rejected' } : a))
      );
      setRejectPopupOpen(false);
      triggerToast(`Rejected application for ${targetApp.startupName}.`, 'rose');
    } catch (err: any) {
      triggerToast(err?.response?.data?.error || 'Failed to record rejection', 'rose');
    } finally {
      setIsProcessing(false);
    }
  };

  const exportCSV = () => {
    if (filteredApplications.length === 0) {
      triggerToast('No application records to export', 'rose');
      return;
    }
    const headers = ['Reference ID', 'Startup Name', 'Founder Name', 'Email', 'Program', 'Status', 'Submitted Timestamp'];
    const rows = filteredApplications.map((a) => [
      a.refId,
      `"${a.startupName}"`,
      `"${a.founderName}"`,
      a.email,
      `"${a.program}"`,
      a.status,
      `"${a.submittedTimestamp}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `superadmin_applications_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Applications CSV exported successfully!', 'cyan');
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'Pending Decision':
        return 'bg-amber-50 text-amber-700 border-amber-200/80';
      case 'Forwarded':
        return 'bg-indigo-50 text-[#28227A] border-indigo-200/80';
      case 'Admitted':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
      case 'Rejected':
        return 'bg-rose-50 text-rose-700 border-rose-200/80';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const formatProgramLabel = (program: string) =>
    program
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="h-screen bg-[#F8FAFC] text-slate-800 flex overflow-hidden antialiased">
      {/* Toast Notification Banner */}
      {toast.show && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold bg-[#101638] text-white ${toast.type === 'emerald'
            ? 'border-emerald-400/40'
            : toast.type === 'rose'
              ? 'border-rose-400/40'
              : 'border-[#28227A]/30'
            }`}
        >
          <div
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${toast.type === 'emerald'
              ? 'bg-emerald-500'
              : toast.type === 'rose'
                ? 'bg-rose-500'
                : 'bg-[#28227A]'
              }`}
          />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Super Admin Left Sidebar */}
      <SuperAdminSidebar />

      {/* Main Content View */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <SuperAdminTopHeader
          title="Applications & Startups"
          subtitle="Review founder submissions, manage admitted startups, and route to incubators."
        />

        {/* Main Scrollable Canvas */}
        <main className="flex-1 overflow-y-auto bg-slate-50/70 px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          {/* Top Two-Tab Switcher */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center h-9 bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/70">
              <button
                type="button"
                onClick={() => switchTab('applications')}
                className={`h-full px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'applications'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Applications</span>
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold tabular-nums leading-none min-w-[1.25rem] inline-flex items-center justify-center">
                  {isLoading && !hasLoadedApps ? (
                    <span className="inline-block h-2.5 w-3.5 rounded-full bg-slate-200 animate-pulse" />
                  ) : (
                    applications.length
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => switchTab('startups')}
                className={`h-full px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === 'startups'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Startups</span>
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold tabular-nums leading-none min-w-[1.25rem] inline-flex items-center justify-center">
                  {isLoadingStartups && !hasLoadedStartups ? (
                    <span className="inline-block h-2.5 w-3.5 rounded-full bg-slate-200 animate-pulse" />
                  ) : (
                    startups.length
                  )}
                </span>
              </button>
            </div>
          </div>

          {activeTab === 'startups' ? (
            <>
              {/* 4 Startups KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Total Startups</span>
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                    {isLoadingStartups && !hasLoadedStartups ? (
                      <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                    ) : (
                      startupStats.total
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">Onboarded across platform</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-medium whitespace-nowrap">
                      All Startups
                    </span>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Active in Incubation</span>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                    {isLoadingStartups && !hasLoadedStartups ? (
                      <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                    ) : (
                      startupStats.active
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">Assigned to incubators</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-medium whitespace-nowrap">
                      Active
                    </span>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Unassigned</span>
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                    {isLoadingStartups && !hasLoadedStartups ? (
                      <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                    ) : (
                      startupStats.unassigned
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">No incubator assigned</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70 text-[10px] font-medium whitespace-nowrap">
                      Needs Routing
                    </span>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">Graduated / Inactive</span>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#28227A] flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                    {isLoadingStartups && !hasLoadedStartups ? (
                      <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                    ) : (
                      startupStats.graduatedOrInactive
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">Completed or archived</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#28227A] border border-indigo-200/70 text-[10px] font-medium whitespace-nowrap">
                      Alumni / Archived
                    </span>
                  </div>
                </div>
              </div>

              {/* Startups Single-Row Filter Toolbar */}
              <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={startupSearch}
                    onChange={(e) => setStartupSearch(e.target.value)}
                    placeholder="Search startup, founder, email, incubator..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 transition shadow-xs"
                  />
                </div>

                <div className="flex items-center h-9 bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60 overflow-x-auto shrink-0">
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'Active', label: 'Active' },
                    { id: 'Unassigned', label: 'Unassigned' },
                    { id: 'Graduated', label: 'Graduated' },
                    { id: 'Inactive', label: 'Inactive' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStartupStatusFilter(t.id)}
                      className={`h-full px-3 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                        startupStatusFilter === t.id
                          ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <select
                  value={startupIncubatorFilter}
                  onChange={(e) => setStartupIncubatorFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 shadow-xs cursor-pointer shrink-0"
                >
                  <option value="ALL">All Incubators</option>
                  {startupIncubatorOptions.map((inc) => (
                    <option key={inc} value={inc}>{inc}</option>
                  ))}
                </select>

                <select
                  value={startupProgramFilter}
                  onChange={(e) => setStartupProgramFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 shadow-xs cursor-pointer shrink-0"
                >
                  <option value="ALL">All Programs</option>
                  <option value="Pre-Incubator Program">Pre-Incubator</option>
                  <option value="Incubator Cohort">Incubator Cohort</option>
                </select>

                <button
                  type="button"
                  onClick={exportStartupsCSV}
                  className="h-9 px-3.5 rounded-lg bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 font-medium text-xs shadow-xs flex items-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
              </div>

              {/* Startups Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs">
                      <tr className="border-b border-slate-200/80 text-xs font-medium text-slate-500 whitespace-nowrap">
                        <th className="py-3.5 px-5">Startup &amp; ID</th>
                        <th className="py-3.5 px-4">Founder</th>
                        <th className="py-3.5 px-4">Incubation / Cohort</th>
                        <th className="py-3.5 px-4">Stage &amp; Traction</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Joined Date</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-medium">
                      {isLoadingStartups && !hasLoadedStartups ? (
                        [1, 2, 3].map((i) => (
                          <tr key={i} className="animate-pulse">
                            <td className="py-4 px-5"><div className="h-4 bg-slate-200 rounded w-36" /></td>
                            <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-28" /></td>
                            <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-28" /></td>
                            <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                            <td className="py-4 px-4"><div className="h-6 bg-slate-200 rounded-full w-20" /></td>
                            <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                            <td className="py-4 px-5 text-right"><div className="h-8 bg-slate-200 rounded w-24 ml-auto" /></td>
                          </tr>
                        ))
                      ) : filteredStartups.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            <Layers className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                            <p className="font-semibold text-slate-600">No startups found matching your criteria.</p>
                            <p className="text-xs text-slate-400">Try adjusting your search query or filters.</p>
                          </td>
                        </tr>
                      ) : (
                        paginatedStartups.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-4 px-5">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-lg bg-[#28227A] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                                  {s.startupName.substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span title={s.startupName} className="font-semibold text-slate-900 text-sm truncate max-w-[180px]">
                                      {s.startupName}
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                                      #{s.refId}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{s.sector}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <p className="font-medium text-slate-800">{s.founderName}</p>
                              <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{s.email}</p>
                            </td>
                            <td className="py-4 px-4">
                              <p className="font-medium text-slate-800 truncate max-w-[180px]" title={s.incubatorName}>
                                {s.incubatorName}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatProgramLabel(s.program)}{s.cohort !== '—' ? ` · ${s.cohort}` : ''}
                              </p>
                            </td>
                            <td className="py-4 px-4">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 font-medium text-[10px] inline-block">
                                {s.stage}
                              </span>
                              <p className="text-[11px] text-slate-500 mt-1">{s.traction}</p>
                            </td>
                            <td className="py-4 px-4">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getStartupStatusBadgeClass(s.status)}`}>
                                {s.status}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-slate-600 text-xs tabular-nums whitespace-nowrap">
                              <p className="font-medium text-slate-700">{s.joinedDate}</p>
                              {s.joinedTime && <p className="text-[11px] text-slate-400 mt-0.5">{s.joinedTime}</p>}
                            </td>
                            <td className="py-4 px-5 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setViewStartup(s)}
                                  title="View Read-Only Dashboard"
                                  aria-label="View Read-Only Dashboard"
                                  className="w-8 h-8 rounded-lg bg-white hover:bg-indigo-50 hover:text-[#28227A] hover:border-indigo-200 text-slate-500 transition flex items-center justify-center border border-slate-200 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openReassignStartupModal(s)}
                                  title="Reassign Incubator"
                                  aria-label="Reassign Incubator"
                                  className="w-8 h-8 rounded-lg bg-white hover:bg-[#28227A] hover:text-white hover:border-[#28227A] text-[#28227A] transition border border-slate-200 flex items-center justify-center cursor-pointer"
                                >
                                  <Building2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setArchiveTarget(s)}
                                  disabled={s.status === 'Inactive'}
                                  title={s.status === 'Inactive' ? 'Already archived' : 'Archive Startup'}
                                  aria-label="Archive Startup"
                                  className={`w-8 h-8 rounded-lg transition border flex items-center justify-center ${
                                    s.status === 'Inactive'
                                      ? 'bg-slate-50 text-slate-300 border-slate-200/70 cursor-not-allowed'
                                      : 'bg-white hover:bg-rose-600 hover:text-white hover:border-rose-600 text-rose-500 border-slate-200 cursor-pointer'
                                  }`}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="inline-flex items-center gap-2 font-medium text-slate-500">
                      <span>Rows per page</span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#28227A] cursor-pointer"
                      >
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                      </select>
                    </label>
                    <span className="font-medium text-slate-500 tabular-nums">
                      Showing{' '}
                      {isLoadingStartups && !hasLoadedStartups ? (
                        <span className="inline-block h-3 w-12 rounded bg-slate-200 animate-pulse align-middle" />
                      ) : (
                        <>
                          <strong className="text-[#1A2151]">{startupsStartIdx}–{startupsEndIdx}</strong> of{' '}
                          <strong className="text-[#1A2151]">{filteredStartups.length}</strong>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safeStartupsPage <= 1 || (isLoadingStartups && !hasLoadedStartups)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </button>
                    <span className="px-2 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      Page {safeStartupsPage} of {startupsTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(startupsTotalPages, p + 1))}
                      disabled={safeStartupsPage >= startupsTotalPages || (isLoadingStartups && !hasLoadedStartups)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
          {/* 4 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Awaiting Decision */}
            <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Awaiting Decision</span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                {isLoading && !hasLoadedApps ? (
                  <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                ) : (
                  stats.pendingCount
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 truncate">Pending review</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70 text-[10px] font-medium whitespace-nowrap">
                  Action Required
                </span>
              </div>
            </div>

            {/* Card 2: Forwarded Applications */}
            <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Forwarded to Incubator</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#28227A] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                {isLoading && !hasLoadedApps ? (
                  <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                ) : (
                  stats.forwardedCount
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 truncate">Assigned for evaluation</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#28227A] border border-indigo-200/70 text-[10px] font-medium whitespace-nowrap">
                  In Review
                </span>
              </div>
            </div>

            {/* Card 3: Admitted Founders */}
            <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Admitted Founders</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                {isLoading && !hasLoadedApps ? (
                  <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                ) : (
                  stats.admittedCount
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 truncate">Cohort seats granted</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-medium whitespace-nowrap">
                  {isLoading && !hasLoadedApps ? (
                    <span className="inline-block h-2.5 w-14 rounded bg-emerald-200/70 animate-pulse align-middle" />
                  ) : (
                    `${stats.acceptanceRate}% Accepted`
                  )}
                </span>
              </div>
            </div>

            {/* Card 4: Total Submissions */}
            <div className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Total Submissions</span>
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums leading-none">
                {isLoading && !hasLoadedApps ? (
                  <span className="inline-block h-7 w-12 rounded-md bg-slate-200 animate-pulse" />
                ) : (
                  stats.totalCount
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 truncate">Pre-Incubator &amp; Cohorts</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-medium whitespace-nowrap">
                  All Submissions
                </span>
              </div>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search founder, email, startup, or ref ID..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 transition shadow-xs"
              />
            </div>

            {/* Segmented Status Tabs */}
            <div className="flex items-center h-9 bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/60 overflow-x-auto shrink-0">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'Pending Decision', label: 'Pending' },
                { id: 'Forwarded', label: 'Forwarded' },
                { id: 'Admitted', label: 'Admitted' },
                { id: 'Rejected', label: 'Rejected' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStatusFilter(t.id)}
                  className={`h-full px-3 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer ${statusFilter === t.id
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Program Dropdown */}
            <select
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 shadow-xs cursor-pointer shrink-0"
            >
              <option value="ALL">All Programs</option>
              <option value="Pre-Incubator Program">Pre-Incubator (₹6,500)</option>
              <option value="Full Incubator Cohort">Incubator Cohort 2026</option>
            </select>

            {/* Export CSV */}
            <button
              type="button"
              onClick={exportCSV}
              className="h-9 px-3.5 rounded-lg bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 font-medium text-xs shadow-xs flex items-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Applications Governance Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs">
                  <tr className="border-b border-slate-200/80 text-xs font-medium text-slate-500 whitespace-nowrap">
                    <th className="py-3.5 px-5">Applicant &amp; Startup</th>
                    <th className="py-3.5 px-4">Program &amp; Fee</th>
                    <th className="py-3.5 px-4">Stage &amp; Traction</th>
                    <th className="py-3.5 px-4">Decision Status</th>
                    <th className="py-3.5 px-4">Submitted</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium">
                  {isLoading && !hasLoadedApps ? (
                    [1, 2, 3].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-4 px-5">
                          <div className="h-4 bg-slate-200 rounded w-40 mb-1" />
                          <div className="h-3 bg-slate-100 rounded w-24" />
                        </td>
                        <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-28" /></td>
                        <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                        <td className="py-4 px-4"><div className="h-6 bg-slate-200 rounded-full w-24" /></td>
                        <td className="py-4 px-4"><div className="h-3 bg-slate-200 rounded w-24" /></td>
                        <td className="py-4 px-5 text-right"><div className="h-8 bg-slate-200 rounded w-28 ml-auto" /></td>
                      </tr>
                    ))
                  ) : filteredApplications.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Layers className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                        <p className="font-bold text-slate-600">No applications found matching your criteria.</p>
                        <p className="text-xs text-slate-400">Try adjusting your search query or reset status filters.</p>
                      </td>
                    </tr>
                  ) : filteredApplications.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-14 px-6 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-400">
                          <Layers className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {applications.length === 0
                            ? 'No applications yet'
                            : 'No applications match your filters'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {applications.length === 0
                            ? 'New startup applications will appear here once submitted.'
                            : 'Try adjusting your search query or clearing active filters.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedApplications.map((app) => (
                      <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Column 1: Applicant & Startup */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-[#28227A] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                              {app.startupName.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  title={app.startupName}
                                  className="font-semibold text-slate-900 text-sm truncate max-w-[190px]"
                                >
                                  {app.startupName}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                                  #{app.refId}
                                </span>
                              </div>
                              <p className="text-slate-500 text-[11px] leading-tight mt-0.5 truncate max-w-[260px]">
                                <span className="font-medium text-slate-600">{app.founderName}</span>{' '}
                                <span className="text-slate-400">· {app.email}</span>
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Column 2: Program & Fee Status */}
                        <td className="py-4 px-4">
                          <div className="space-y-1">
                            <p className="font-medium text-slate-800 text-xs">{formatProgramLabel(app.program)}</p>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200/80">
                              <CheckCircle className="w-3 h-3 text-slate-400" />
                              <span>{app.feeStatus}</span>
                            </span>
                          </div>
                        </td>

                        {/* Column 3: Stage & Traction */}
                        <td className="py-4 px-4">
                          <div className="space-y-1">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 font-medium text-[10px] inline-block">
                              {app.stage}
                            </span>
                            <p className="text-[11px] text-slate-500">{app.traction}</p>
                          </div>
                        </td>

                        {/* Column 4: Super Admin Decision Status */}
                        <td className="py-4 px-4">
                          <div className="space-y-1">
                            <div
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getStatusBadgeClass(
                                app.status
                              )}`}
                            >
                              {app.status === 'Pending Decision' && (
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              )}
                              {app.status === 'Forwarded' && (
                                <Building2 className="w-3 h-3 text-[#28227A]" />
                              )}
                              {app.status === 'Admitted' && (
                                <Check className="w-3 h-3 text-emerald-600" />
                              )}
                              {app.status === 'Rejected' && <X className="w-3 h-3 text-rose-500" />}
                              <span>{app.status}</span>
                            </div>

                            {app.status === 'Forwarded' && app.incubatorName && app.incubatorName !== 'General Application' && (
                              <p className="text-[11px] text-slate-500 flex items-center gap-1 max-w-[180px] truncate" title={app.incubatorName}>
                                <span className="text-slate-400">to</span>
                                <span className="text-[#28227A] font-medium truncate">{app.incubatorName}</span>
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Column 5: Submitted Timestamp (2-line date / time) */}
                        <td className="py-4 px-4 text-slate-600 text-xs tabular-nums whitespace-nowrap">
                          {app.rawRecord?.created_at ? (
                            <div className="leading-tight">
                              <p className="font-medium text-slate-700">
                                {new Date(app.rawRecord.created_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {new Date(app.rawRecord.created_at).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                          ) : (
                            <span>{app.submittedTimestamp}</span>
                          )}
                        </td>

                        {/* Column 6: Compact Icon Governance Actions */}
                        <td className="py-4 px-5 text-right">
                          {(() => {
                            const actionLocked =
                              app.status === 'Forwarded' ||
                              app.status === 'Admitted' ||
                              app.status === 'Rejected';
                            const lockReason = actionLocked
                              ? `Cannot modify — status is ${app.status}`
                              : undefined;
                            return (
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openDossierModal(app)}
                                  title="Inspect Application Dossier"
                                  aria-label="Inspect Application Dossier"
                                  className="w-8 h-8 rounded-lg bg-white hover:bg-indigo-50 hover:text-[#28227A] hover:border-indigo-200 text-slate-500 transition flex items-center justify-center border border-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A]"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openAssignModal(app)}
                                  disabled={actionLocked}
                                  title={lockReason || 'Forward to Incubator'}
                                  aria-label={lockReason || 'Forward to Incubator'}
                                  className={`w-8 h-8 rounded-lg transition border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] ${
                                    actionLocked
                                      ? 'bg-slate-50 text-slate-300 border-slate-200/70 cursor-not-allowed'
                                      : 'bg-white hover:bg-[#28227A] hover:text-white hover:border-[#28227A] text-[#28227A] border-slate-200 cursor-pointer'
                                  }`}
                                >
                                  <Building2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openRejectPopup(app)}
                                  disabled={actionLocked}
                                  title={lockReason || 'Reject Application'}
                                  aria-label={lockReason || 'Reject Application'}
                                  className={`w-8 h-8 rounded-lg transition border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                                    actionLocked
                                      ? 'bg-slate-50 text-slate-300 border-slate-200/70 cursor-not-allowed'
                                      : 'bg-white hover:bg-rose-600 hover:text-white hover:border-rose-600 text-rose-500 border-slate-200 cursor-pointer'
                                  }`}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>

                                {app.status === 'Rejected' && (
                                  <button
                                    type="button"
                                    onClick={() => handleReaccept(app)}
                                    disabled={isProcessing}
                                    title="Re-accept Application"
                                    aria-label="Re-accept Application"
                                    className="w-8 h-8 rounded-lg bg-white hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-emerald-600 transition border border-slate-200 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="inline-flex items-center gap-2 font-medium text-slate-500">
                  <span>Rows per page</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#28227A] cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>
                <span className="font-medium text-slate-500 tabular-nums">
                  Showing{' '}
                  {isLoading && !hasLoadedApps ? (
                    <span className="inline-block h-3 w-12 rounded bg-slate-200 animate-pulse align-middle" />
                  ) : (
                    <>
                      <strong className="text-[#1A2151]">{appsStartIdx}–{appsEndIdx}</strong> of{' '}
                      <strong className="text-[#1A2151]">{filteredApplications.length}</strong>
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeAppsPage <= 1 || (isLoading && !hasLoadedApps)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <span className="px-2 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                  Page {safeAppsPage} of {appsTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(appsTotalPages, p + 1))}
                  disabled={safeAppsPage >= appsTotalPages || (isLoading && !hasLoadedApps)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
            </>
          )}
        </main>
      </div>

      {/* MODAL 1: APPLICANT DOSSIER MODAL */}
      {dossierModalOpen && activeApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0A0E26]/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-4xl h-[90vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 bg-[#101638] text-white flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#28227A] text-white font-black text-sm flex items-center justify-center shadow-md">
                  {activeApp.startupName.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black tracking-tight">{activeApp.startupName}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-indigo-300 text-xs font-bold tabular-nums">
                      #{activeApp.refId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Founder: <span className="font-bold text-white">{activeApp.founderName}</span> ({activeApp.email})
                  </p>
                </div>
              </div>

              {/* DESIGN B: TARGET INCUBATOR SHOWCASE PANEL */}
              <div className="flex items-center gap-3 bg-white/10 border border-indigo-400/30 rounded-2xl px-4 py-2 shrink-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-400/20 text-indigo-200 flex items-center justify-center font-bold text-xs shrink-0">
                  <Building2 className="w-4 h-4 text-indigo-300" />
                </div>
                <div className="text-left">
                  <span className="text-xs font-medium text-indigo-200 block">
                    Target Incubator
                  </span>
                  <span className="text-sm sm:text-base font-black text-white tracking-tight">
                    {activeApp.incubatorName}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setDossierModalOpen(false)}
                className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dossier Tabs */}
            <div className="bg-slate-100 border-b border-slate-200 px-6 py-2 flex items-center gap-2 shrink-0 overflow-x-auto text-xs font-bold">
              {[
                { id: 1, label: 'Tab 1: Founder & Contact' },
                { id: 2, label: 'Tab 2: Problem & Solution' },
                { id: 3, label: 'Tab 3: Market & Traction' },
                { id: 4, label: 'Tab 4: Commitment & Mindset' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDossierTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer ${dossierTab === t.id
                    ? 'bg-white text-[#1A2151] shadow-2xs border border-slate-200'
                    : 'text-slate-500 hover:text-[#1A2151]'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50 space-y-4">
              {dossierTab === 1 && (
                <div className="space-y-4">
                  {activeApp.status === 'Forwarded' && activeApp.incubatorName && activeApp.incubatorName !== 'General Application' && (
                    <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-2xl flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-[#28227A] text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-black text-[#1E1960] text-xs">
                            Forwarded to {activeApp.incubatorName}
                          </p>
                          <p className="text-[11px] text-[#28227A] font-medium">
                            Assigned by Super Admin for incubator evaluation & cohort admission decision.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
                      <span className="text-xs text-slate-500">Phone & WhatsApp</span>
                      <p className="font-bold text-[#1A2151] text-sm">{activeApp.dossier.phone}</p>
                    </div>
                    <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
                      <span className="text-xs text-slate-500">Primary Location</span>
                      <p className="font-bold text-[#1A2151] text-sm">{activeApp.dossier.location}</p>
                    </div>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
                    <span className="text-xs text-slate-500">Founder Experience & Bio</span>
                    <p className="text-slate-700 leading-relaxed font-medium">{activeApp.dossier.experience}</p>
                  </div>
                </div>
              )}

              {dossierTab === 2 && (
                <div className="space-y-4">
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
                    <span className="text-xs text-slate-500">The Core Problem Addressed</span>
                    <p className="text-slate-700 leading-relaxed font-medium">{activeApp.dossier.problem}</p>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
                    <span className="text-xs text-slate-500">Product Solution & Differentiation</span>
                    <p className="text-slate-700 leading-relaxed font-medium">{activeApp.dossier.solution}</p>
                  </div>
                </div>
              )}

              {dossierTab === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-xs text-slate-500">TAM Estimate</span>
                      <p className="font-extrabold text-[#1A2151] mt-1">{activeApp.dossier.tam}</p>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-xs text-slate-500">Monthly Burn</span>
                      <p className="font-extrabold text-[#1A2151] mt-1">{activeApp.dossier.burn}</p>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-xs text-slate-500">Traction</span>
                      <p className="font-extrabold text-emerald-600 mt-1">{activeApp.traction}</p>
                    </div>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
                    <span className="text-xs text-slate-500">Business Model & Revenue</span>
                    <p className="text-slate-700 leading-relaxed font-medium">{activeApp.dossier.revenueModel}</p>
                  </div>
                </div>
              )}

              {dossierTab === 4 && (
                <div className="space-y-4">
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Weekly Hours Dedicated</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-extrabold">
                        {activeApp.dossier.weeklyHours}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed font-medium">{activeApp.dossier.mindset}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions inside Modal */}
            <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between shrink-0 flex-wrap gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-500">Current Status:</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${getStatusBadgeClass(activeApp.status)}`}>
                  {activeApp.status}
                </span>
                {activeApp.status === 'Forwarded' && activeApp.incubatorName && activeApp.incubatorName !== 'General Application' && (
                  <span className="text-xs font-bold text-[#28227A] bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#28227A]" />
                    <span>Forwarded to: <strong className="text-[#1E1960] font-black">{activeApp.incubatorName}</strong></span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {activeApp.status === 'Rejected' ? (
                  <button
                    disabled={isProcessing}
                    onClick={() => {
                      setDossierModalOpen(false);
                      handleReaccept(activeApp);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Re-accept Application</span>
                  </button>
                ) : (
                  <>
                    <button
                      disabled={activeApp.status === 'Forwarded' || activeApp.status === 'Admitted'}
                      onClick={() => {
                        setDossierModalOpen(false);
                        openRejectPopup(activeApp);
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none font-extrabold text-xs transition-all border border-rose-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Reject Application</span>
                    </button>
                    <button
                      disabled={activeApp.status === 'Forwarded' || activeApp.status === 'Admitted'}
                      onClick={() => {
                        setDossierModalOpen(false);
                        openAssignModal(activeApp);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#28227A] hover:bg-[#1E1960] text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none font-extrabold text-xs shadow-md shadow-[#28227A]/20 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Forward to Incubator</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN / FORWARD TO INCUBATOR MODAL (shared for Application & Startup reassign) */}
      {assignModalOpen && (targetApp || reassignStartup) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0E26]/70 backdrop-blur-xs">
          <div className="bg-white max-w-lg w-full rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-[#28227A] flex items-center justify-center font-bold shadow-inner">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#1A2151]">
                    {reassignStartup ? 'Reassign Incubator' : 'Forward to Incubator'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Assign <strong className="text-slate-800">{reassignStartup ? reassignStartup.startupName : targetApp?.startupName}</strong> {reassignStartup ? 'to a new partner incubator' : 'for partner incubator review'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setAssignModalOpen(false); setReassignStartup(null); }}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Box with Search Icon */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={incubatorSearch}
                onChange={(e) => setIncubatorSearch(e.target.value)}
                placeholder="Search incubator by name, location, or founder..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#28227A] focus:border-transparent transition-all"
              />
            </div>

            {/* Incubators List */}
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {isLoadingIncubators ? (
                <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#28227A]" />
                  <span>Loading registered incubators...</span>
                </div>
              ) : filteredIncubators.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No incubators found matching &quot;{incubatorSearch}&quot;
                </div>
              ) : (
                filteredIncubators.map((inc) => {
                  const isSelected = selectedIncubatorId === inc.id;
                  return (
                    <div
                      key={inc.id}
                      onClick={() => setSelectedIncubatorId(inc.id)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isSelected
                        ? 'border-[#28227A] bg-indigo-50/70 shadow-xs ring-1 ring-[#28227A]/25'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/80 bg-white'
                        }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        {inc.logo_url ? (
                          <img
                            src={inc.logo_url}
                            alt={inc.name}
                            className="w-11 h-11 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${isSelected ? 'bg-[#28227A] text-white shadow-xs' : 'bg-slate-100 text-[#1A2151]'
                              }`}
                          >
                            <Building2 className="w-5 h-5 text-current" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-extrabold text-[#1A2151] truncate">{inc.name}</p>
                          <p className="text-[11px] text-slate-500 font-medium line-clamp-1 mt-0.5">
                            {inc.description || 'Verified Partner Incubator'}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'border-[#28227A] bg-[#28227A]' : 'border-slate-300 bg-white'
                          }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Super Admin Notes for Incubator */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Super Admin Notes / Evaluation Instructions
              </label>
              <textarea
                value={superAdminNotes}
                onChange={(e) => setSuperAdminNotes(e.target.value)}
                rows={3}
                placeholder="Write specific guidelines, referral context, or focal evaluation areas for the selected incubator review committee..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs font-medium bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#28227A] focus:border-transparent transition resize-none"
              />
            </div>

            <div className="p-3 bg-indigo-50/60 border border-indigo-200/80 rounded-xl text-[11px] text-[#1E1960] font-medium leading-relaxed">
              The application request will be transferred to this incubator. The incubator admin will evaluate and make the final <strong>Accept</strong> or <strong>Reject</strong> decision.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => { setAssignModalOpen(false); setReassignStartup(null); }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={reassignStartup ? confirmStartupReassign : confirmAssignment}
                disabled={!selectedIncubatorId || isProcessing}
                className="px-5 py-2.5 rounded-xl bg-[#28227A] hover:bg-[#1E1960] text-white font-extrabold text-xs shadow-md transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5"
              >
                {isProcessing
                  ? reassignStartup ? 'Reassigning...' : 'Forwarding...'
                  : reassignStartup ? 'Confirm Reassignment' : 'Forward Request to Incubator'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: REJECT DIALOG */}
      {rejectPopupOpen && targetApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0E26]/70 backdrop-blur-xs">
          <div className="bg-white max-w-md w-full rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-inner">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-black text-[#1A2151]">Reject Application</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Rejecting platform application for <strong className="text-[#1A2151]">{targetApp.startupName}</strong> (#{targetApp.refId}).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Reason for rejection (Optional feedback)</label>
              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={3}
                placeholder="e.g. Market size needs further validation before joining this cohort..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRejectPopupOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmRejection}
                disabled={isProcessing}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* STARTUP PROFILE MODAL */}
      {activeStartup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0E26]/70 backdrop-blur-xs">
          <div className="bg-white max-w-lg w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#28227A] text-white font-semibold flex items-center justify-center shrink-0">
                  {activeStartup.startupName.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 truncate">{activeStartup.startupName}</h3>
                  <p className="text-[11px] text-slate-500">#{activeStartup.refId} · {activeStartup.sector}</p>
                </div>
              </div>
              <button onClick={() => setActiveStartup(null)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 block">Founder</span>
                <p className="font-semibold text-slate-800 mt-0.5">{activeStartup.founderName}</p>
                <p className="text-[11px] text-slate-500 truncate">{activeStartup.email}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 block">Incubator &amp; Cohort</span>
                <p className="font-semibold text-slate-800 mt-0.5">{activeStartup.incubatorName}</p>
                <p className="text-[11px] text-slate-500">{formatProgramLabel(activeStartup.program)} · {activeStartup.cohort}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 block">Stage &amp; Traction</span>
                <p className="font-semibold text-slate-800 mt-0.5">{activeStartup.stage}</p>
                <p className="text-[11px] text-slate-500">{activeStartup.traction}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 block">Status &amp; Joined</span>
                <p className="font-semibold text-slate-800 mt-0.5">{activeStartup.status}</p>
                <p className="text-[11px] text-slate-500">{activeStartup.joinedDate}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setActiveStartup(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => {
                  const s = activeStartup;
                  setActiveStartup(null);
                  openReassignStartupModal(s);
                }}
                className="px-4 py-2 rounded-lg bg-[#28227A] hover:bg-[#1E1960] text-white font-semibold cursor-pointer"
              >
                Reassign Incubator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARCHIVE STARTUP CONFIRMATION MODAL */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0E26]/70 backdrop-blur-xs">
          <div className="bg-white max-w-sm w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Archive Startup</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Mark <strong className="text-slate-900">{archiveTarget.startupName}</strong> as Inactive / Archived?
            </p>
            <div className="flex justify-end gap-2">
              <button
                disabled={isProcessing}
                onClick={() => setArchiveTarget(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={isProcessing}
                onClick={confirmArchiveStartup}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? 'Archiving...' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STARTUP READ-ONLY DASHBOARD OVERLAY MODAL */}
      {viewStartup && (
        <StartupReadOnlyModal
          startupId={viewStartup.id}
          fallbackName={viewStartup.startupName}
          onClose={() => setViewStartup(null)}
        />
      )}
    </div>
  );
}

function StartupReadOnlyModal({
  startupId,
  fallbackName,
  onClose,
}: {
  startupId: string;
  fallbackName: string;
  onClose: () => void;
}) {
  const { startup, isLoading, error } = useStartup(startupId, {
    enabled: Boolean(startupId),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const startupName = startup?.startup_name || startup?.name || fallbackName;
  const notFound = Boolean(error || (!isLoading && !startup));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 md:p-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {startupName}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-[#28227A] border border-indigo-200/80 whitespace-nowrap shrink-0">
              <Eye className="w-3 h-3" />
              <span>Read-Only View</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 bg-[#F8FAFC]">
          {isLoading ? (
            <div className="min-h-[360px] w-full flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#28227A]" />
              <p className="text-xs font-medium text-slate-500">Loading startup dashboard...</p>
            </div>
          ) : notFound || !startup ? (
            <div className="min-h-[360px] w-full flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Startup Not Found</h3>
              <p className="text-xs text-slate-500">
                This startup could not be loaded or no longer exists.
              </p>
            </div>
          ) : (
            <StartupDashboard
              startupId={startupId}
              initialStartup={startup}
              readOnly={true}
              backUrl="/super-admin/applications?tab=startups"
            />
          )}
        </div>
      </div>
    </div>
  );
}
