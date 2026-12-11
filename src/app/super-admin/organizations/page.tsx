'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SuperAdminSidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import AddOrganizationDrawer, { PricingTierOption } from '@/frontend/components/super-admin/AddOrganizationDrawer';
import { exportArba360Pdf } from '@/frontend/components/shared/ExportPdfButton';
import { supabase } from '@/backend/lib/supabase';
import {
  Search,
  Plus,
  Download,
  FileDown,
  FileSpreadsheet,
  Filter,
  MoreVertical,
  Eye,
  RotateCcw,
  Lock,
  ExternalLink,
  RefreshCw,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  X,
  Building2,
  Mail,
  Phone,
  MapPin,
  Globe,
  Sliders,
  CreditCard,
  Ban,
  Copy,
  Send,
  FileText,
  MessageSquare,
  Check,
  Loader2,
  Pencil,
} from 'lucide-react';

interface Organization {
  id: string;
  name: string;
  logo: string;
  website: string;
  adminName: string;
  adminEmail: string;
  phone: string;
  address: string;
  tier: 'Free Tier' | 'Pro' | 'Enterprise';
  planDisplayName?: string;
  cost: number;
  billingEmail: string;
  trialDaysLeft?: number | null;
  trialEndsAt?: string | null;
  usersCount: number;
  startupsCount: number;
  maxStartups: number;
  paymentStatus: 'Paid' | 'Overdue' | 'Suspended' | 'Pending';
  lastPayment: string;
  nextBilling: string;
  status: 'Active' | 'Blocked' | 'Suspended';
  blockReason?: string | null;
  features: string[];
  invoices: { id: string; invoice_number?: string; date: string; amount: number; currency?: string; status: string; invoice_url?: string | null }[];
  notes: { id?: string; text: string; author: string; time?: string; created_at?: string }[];
  activityLogs?: { id: string; action: string; description?: string; triggered_by?: string; created_at: string }[];
}

const formatRelativeTime = (val?: string | null) => {
  if (!val) return '';
  const ms = Date.now() - new Date(val).getTime();
  if (Number.isNaN(ms)) return val;
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(val).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const extractFeatures = (raw: any): string[] => {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'object') return [];
  const labels: Record<string, string> = {
    mentorship: '1-on-1 Mentorship CRM',
    csv_export: 'CSV Export & Reports',
    ai_features: 'AI Evaluation & Matching',
    api_access: 'Dedicated REST API',
    evaluations: 'Cohort Evaluations',
    reports: 'Analytics & Reports',
  };
  return Object.entries(raw)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => labels[k] || k.replace(/_/g, ' '));
};

const fmtDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

function OrganizationsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const drawerRef = useRef<HTMLDivElement>(null);

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sortBy, setSortBy] = useState<'recent' | 'name_asc' | 'startups_desc' | 'users_desc'>('recent');

  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerOrgId, setDrawerOrgId] = useState<string | null>(null);
  const [openKebabId, setOpenKebabId] = useState<string | null>(null);
  const [showTierSelector, setShowTierSelector] = useState(false);
  const [isDrawerEditing, setIsDrawerEditing] = useState(false);
  const [pendingTier, setPendingTier] = useState<'Free Tier' | 'Pro' | 'Enterprise'>('Pro');
  const [showActivityPanel, setShowActivityPanel] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [blockModal, setBlockModal] = useState<{
    ids: string[];
    name: string;
    isBulk?: boolean;
  } | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isAddOrgOpen, setIsAddOrgOpen] = useState(false);
  const [pricingTiers, setPricingTiers] = useState<PricingTierOption[]>([]);
  const [createdCredentials, setCreatedCredentials] = useState<{
    orgId: string;
    orgName: string;
    email: string;
    password: string;
  } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState<'csv' | 'pdf' | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen && !openKebabId) return;
    const onOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
      const target = e.target as HTMLElement | null;
      if (openKebabId && !target?.closest('[data-kebab-root]')) {
        setOpenKebabId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setOpenKebabId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen, openKebabId]);

  const fetchAllExportOrgs = async (): Promise<{ rows: Organization[]; adminLabel: string }> => {
    const { data: { session } } = await supabase.auth.getSession();
    const adminLabel = session?.user?.email || 'Super Admin';
    if (selectedIds.length > 0) {
      return { rows: orgs.filter((o) => selectedIds.includes(o.id)), adminLabel };
    }
    const headers: Record<string, string> = {};
    if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    const params = new URLSearchParams({
      search: searchQuery,
      tier: tierFilter,
      status: statusFilter,
      payment: paymentFilter,
      sort: sortBy,
      export: 'true',
    });
    const res = await fetch(`/api/v1/super-admin/organizations?${params.toString()}`, { headers });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to fetch organizations for export');
    }
    return { rows: (json.data || []).map(mapViewRow), adminLabel };
  };

  const handleExportCsv = async () => {
    setExportMenuOpen(false);
    if (orgs.length === 0 || exportingType) return;
    setExportingType('csv');
    try {
      const { rows } = await fetchAllExportOrgs();
      const headers = [
        'Org name',
        'Admin name',
        'Admin email',
        'Tier',
        'Users',
        'Startups',
        'Payment status',
        'Last payment',
        'Next billing',
        'Status',
      ];
      const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.map(esc).join(','),
        ...rows.map((o) =>
          [
            o.name,
            o.adminName,
            o.adminEmail,
            o.tier,
            o.usersCount,
            o.startupsCount,
            o.paymentStatus,
            o.lastPayment,
            o.nextBilling,
            o.status,
          ]
            .map(esc)
            .join(',')
        ),
      ];
      const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arba360-organizations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Exported ${rows.length} organization(s) to CSV`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to export CSV', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPdf = async () => {
    setExportMenuOpen(false);
    if (orgs.length === 0 || exportingType) return;
    setExportingType('pdf');
    try {
      const { rows, adminLabel } = await fetchAllExportOrgs();
      const generatedAt = new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const filters: string[] = [];
      if (tierFilter !== 'All') filters.push(`Tier: ${tierFilter}`);
      if (statusFilter !== 'All') filters.push(`Status: ${statusFilter}`);
      if (paymentFilter !== 'All') filters.push(`Payment: ${paymentFilter}`);
      if (searchQuery.trim()) filters.push(`Search: "${searchQuery.trim()}"`);
      filters.push(`Sort: ${sortBy}`);
      if (selectedIds.length > 0) filters.push(`Selected: ${selectedIds.length}`);

      await exportArba360Pdf({
        title: 'Organizations Report',
        subtitle: `Generated by ${adminLabel} (${rows.length} total)`,
        generatedAt,
        filtersSummary: filters.join('  •  '),
        columns: [
          'Org name',
          'Admin',
          'Tier',
          'Users',
          'Startups',
          'Payment status',
          'Last payment',
          'Next billing',
          'Status',
        ],
        rows: rows.map((o) => [
          o.name,
          o.adminName,
          o.tier,
          o.usersCount,
          o.startupsCount,
          o.paymentStatus,
          o.lastPayment,
          o.nextBilling,
          o.status,
        ]),
        fileName: `arba360-organizations-${new Date().toISOString().slice(0, 10)}.pdf`,
        rightAlignColumns: [3, 4],
        statusColumns: [5, 8],
      });
      showToast('PDF exported successfully!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to export PDF', 'error');
    } finally {
      setExportingType(null);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [newNoteText, setNewNoteText] = useState('');
  const [showBlockInput, setShowBlockInput] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const mapViewRow = (r: any): Organization => {
    const trialEndsAt = r.trial_ends_at || null;
    const trialDaysLeft = trialEndsAt
      ? Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null;
    return {
      id: r.id,
      name: r.name,
      logo: r.logo || '',
      website: r.website || '',
      adminName: r.admin_name || r.name,
      adminEmail: r.admin_email || '',
      phone: r.phone || '',
      address: r.address || '',
      tier: ((r.tier === 'Free' ? 'Free Tier' : r.tier) || 'Free Tier') as Organization['tier'],
      planDisplayName: r.plan_display_name || `${r.tier || 'Free'} Tier`,
      cost: Number(r.cost || 0),
      billingEmail: r.billing_email || r.admin_email || '',
      trialDaysLeft,
      trialEndsAt,
      usersCount: Number(r.users_count || 0),
      startupsCount: Number(r.startups_count || 0),
      maxStartups: Number(r.max_startups || 20),
      paymentStatus: (r.payment_status || 'Pending') as Organization['paymentStatus'],
      lastPayment: fmtDate(r.last_payment_date),
      nextBilling: fmtDate(r.next_billing_date),
      status: (r.status || 'Active') as Organization['status'],
      blockReason: r.block_reason || null,
      features: extractFeatures(r.features_enabled),
      invoices: Array.isArray(r.invoices) ? r.invoices : [],
      notes: Array.isArray(r.notes) ? r.notes : [],
      activityLogs: Array.isArray(r.activity_logs) ? r.activity_logs : [],
    };
  };

  const fetchOrganizations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const params = new URLSearchParams({
        search: searchQuery,
        tier: tierFilter,
        status: statusFilter,
        payment: paymentFilter,
        sort: sortBy,
        page: String(page),
        limit: String(limit),
      });

      const res = await fetch(`/api/v1/super-admin/organizations?${params.toString()}`, { headers });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load organizations');
      }

      const mapped: Organization[] = (json.data || []).map(mapViewRow);

      setOrgs(mapped);
      setTotalCount(Number(json.total || 0));
      if (Array.isArray(json.pricing_tiers)) {
        setPricingTiers(json.pricing_tiers);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load organizations');
      setOrgs([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, tierFilter, statusFilter, paymentFilter, sortBy, page, limit]);

  const fetchOrgDetails = useCallback(async (orgId: string) => {
    setDrawerLoading(true);
    setDrawerError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/v1/super-admin/organizations/${orgId}`, { headers });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load organization details');
      }
      const detailed = mapViewRow(json.data);
      setSelectedOrg(detailed);
      setPendingTier(detailed.tier);
    } catch (err: any) {
      setDrawerError(err?.message || 'Failed to load organization details');
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  const openOrgDrawer = useCallback(
    (orgId: string, preview?: Organization) => {
      setDrawerOrgId(orgId);
      if (preview) {
        setSelectedOrg(preview);
        setPendingTier(preview.tier);
      }
      setShowTierSelector(false);
      setIsDrawerEditing(false);
      setShowActivityPanel(false);
      const next = new URLSearchParams(searchParams?.toString() || '');
      next.set('org', orgId);
      router.replace(`/super-admin/organizations?${next.toString()}`, { scroll: false });
      fetchOrgDetails(orgId);
    },
    [fetchOrgDetails, router, searchParams]
  );

  const closeOrgDrawer = useCallback(() => {
    setDrawerOrgId(null);
    setSelectedOrg(null);
    setDrawerError(null);
    setShowTierSelector(false);
    setIsDrawerEditing(false);
    setShowActivityPanel(false);
    const next = new URLSearchParams(searchParams?.toString() || '');
    next.delete('org');
    const qs = next.toString();
    router.replace(qs ? `/super-admin/organizations?${qs}` : '/super-admin/organizations', {
      scroll: false,
    });
  }, [router, searchParams]);

  // Open drawer if ?org=<id> is present on initial load
  useEffect(() => {
    const qOrg = searchParams?.get('org');
    if (qOrg && qOrg !== drawerOrgId) {
      setDrawerOrgId(qOrg);
      fetchOrgDetails(qOrg);
    }
  }, [searchParams, drawerOrgId, fetchOrgDetails]);

  // Close drawer on Escape & keep focus inside drawer
  useEffect(() => {
    if (!drawerOrgId) return;
    drawerRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmState) setConfirmState(null);
        else closeOrgDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOrgId, confirmState, closeOrgDrawer]);

  const runDrawerAction = async (
    orgId: string,
    action: string,
    payload: Record<string, any> = {}
  ) => {
    setActionBusy(action);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/v1/super-admin/organizations/${orgId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Action failed');
      }
      showToast(json.message || 'Updated successfully');
      await Promise.all([fetchOrganizations(), fetchOrgDetails(orgId)]);
      return json;
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
      throw err;
    } finally {
      setActionBusy(null);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchOrganizations();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchOrganizations]);

  const filteredOrgs = orgs;

  const currentPageIds = orgs.map((o) => o.id);
  const allOnPageSelected =
    currentPageIds.length > 0 && currentPageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllOrgs = (checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...currentPageIds])));
    } else {
      setSelectedIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    }
  };
  const toggleSelectOrg = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const handleSelectAllMatching = async () => {
    try {
      const { rows } = await fetchAllExportOrgs();
      setSelectedIds(rows.map((r) => r.id));
      showToast(`Selected all ${rows.length} matching organizations`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to select all organizations', 'error');
    }
  };

  const patchOrganization = async (payload: Record<string, any>) => {
    const { data: { session } } = await supabase.auth.getSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    const res = await fetch('/api/v1/super-admin/organizations', {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Update failed');
    }
  };

  const handleAddNote = async () => {
    if (!newNoteText.trim() || !selectedOrg) return;
    const text = newNoteText.trim();
    const optimisticNote = {
      id: `temp-${Date.now()}`,
      text,
      author: 'You',
      created_at: new Date().toISOString(),
    };
    const prevNotes = selectedOrg.notes;
    setSelectedOrg({ ...selectedOrg, notes: [optimisticNote, ...prevNotes] });
    setNewNoteText('');
    try {
      await runDrawerAction(selectedOrg.id, 'add_note', { note: text });
    } catch {
      setSelectedOrg({ ...selectedOrg, notes: prevNotes });
    }
  };

  const handleToggleBlock = () => {
    if (!selectedOrg) return;
    if (selectedOrg.status === 'Blocked') {
      setConfirmState({
        title: `Unblock ${selectedOrg.name}?`,
        message: 'This will restore dashboard access for this organization.',
        confirmLabel: 'Unblock Organization',
        onConfirm: async () => {
          await runDrawerAction(selectedOrg.id, 'toggle_block');
          setConfirmState(null);
        },
      });
      return;
    }
    setBlockReasonInput('');
    setBlockModal({ ids: [selectedOrg.id], name: selectedOrg.name });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Left Sidebar */}
      <SuperAdminSidebar />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <SuperAdminTopHeader searchPlaceholder="Global search..." />

        {/* Inner Content Area (24px spacing) */}
        <main className="px-4 sm:px-6 lg:px-8 py-6 space-y-6 flex-1">
          {/* Page Header Row: Title + Subtitle left, Add Organization far right */}
          <div className="flex items-center justify-between gap-4 w-full">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
                Organizations Directory
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                Manage tenant incubators, subscription tiers, and billing health.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAddOrgOpen(true)}
              aria-label="Add Organization"
              title="Add Organization"
              className="h-10 px-3 sm:px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white text-xs font-semibold shadow-2xs flex items-center justify-center gap-1.5 shrink-0 ml-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Organization</span>
            </button>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by org name, admin email..."
                  className="w-full h-9 pl-10 pr-4 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500 focus-visible:ring-2 focus-visible:ring-sky-500/30 transition"
                />
              </div>

              {/* Tier Filter */}
              <div className="relative">
                <select
                  value={tierFilter}
                  onChange={(e) => {
                    setTierFilter(e.target.value);
                    setPage(1);
                  }}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <option value="All">Tier: All</option>
                  <option value="Free Tier">Tier: Free Tier</option>
                  <option value="Pro">Tier: Pro</option>
                  <option value="Enterprise">Tier: Enterprise</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <option value="All">Status: All</option>
                  <option value="Active">Status: Active</option>
                  <option value="Suspended">Status: Suspended</option>
                  <option value="Blocked">Status: Blocked</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Payment Status Filter */}
              <div className="relative">
                <select
                  value={paymentFilter}
                  onChange={(e) => {
                    setPaymentFilter(e.target.value);
                    setPage(1);
                  }}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <option value="All">Payment: All</option>
                  <option value="Paid">Payment: Paid</option>
                  <option value="Overdue">Payment: Overdue</option>
                  <option value="Suspended">Payment: Suspended</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {(searchQuery.trim() !== '' ||
                tierFilter !== 'All' ||
                statusFilter !== 'All' ||
                paymentFilter !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setTierFilter('All');
                      setStatusFilter('All');
                      setPaymentFilter('All');
                      setPage(1);
                    }}
                    className="text-xs font-semibold text-blue-600 hover:underline px-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
                  >
                    Clear filters
                  </button>
                )}
            </div>

            <div className="flex items-center gap-2.5 self-end lg:self-auto">
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as any);
                    setPage(1);
                  }}
                  className="appearance-none h-9 pl-3 pr-8 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <option value="recent">Sort: Recent</option>
                  <option value="name_asc">Sort: Name (A–Z)</option>
                  <option value="startups_desc">Sort: Most Startups</option>
                  <option value="users_desc">Sort: Most Users</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Unified Export Dropdown */}
              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  disabled={orgs.length === 0 || Boolean(exportingType)}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {exportingType ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{exportingType ? 'Exporting...' : 'Export'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {exportMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30 text-xs"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportCsv}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:bg-slate-50"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Export as CSV</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportPdf}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:bg-slate-50"
                    >
                      <FileDown className="w-3.5 h-3.5 text-blue-600" />
                      <span>Export as PDF</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Organizations Data Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            {allOnPageSelected && totalCount > orgs.length && selectedIds.length < totalCount && (
              <div className="px-4 py-2 bg-sky-50 border-b border-sky-100 text-xs text-sky-900 flex items-center justify-center gap-2">
                <span>All {orgs.length} organizations on this page are selected.</span>
                <button
                  type="button"
                  onClick={handleSelectAllMatching}
                  className="font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Select all {totalCount}
                </button>
              </div>
            )}
            <div className={`overflow-x-auto ${filteredOrgs.length > 0 ? 'min-h-[240px]' : ''}`}>
              <table className="w-full text-left text-xs">
                <thead className="sticky top-16 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/80 text-slate-500 font-medium text-xs">
                  <tr>
                    <th className="p-4 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select current page organizations"
                        checked={allOnPageSelected}
                        onChange={(e) => toggleSelectAllOrgs(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-4 px-3">Organization Name</th>
                    <th className="py-4 px-3">Admin Name</th>
                    <th className="py-4 px-3">Subscription Tier</th>
                    <th className="py-4 px-3 text-center">Users</th>
                    <th className="py-4 px-3 text-center">Startups</th>
                    <th className="py-4 px-3">Payment Status</th>
                    <th className="py-4 px-3">Last Payment</th>
                    <th className="py-4 px-3">Next Billing</th>
                    <th className="py-4 px-3">Status</th>
                    <th className="py-4 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {loading ? (
                    [1, 2, 3, 4].map((n) => (
                      <tr key={n} className="animate-pulse">
                        <td className="p-4"><div className="w-4 h-4 bg-slate-200 rounded" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-36" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-28" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-16" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-8 mx-auto" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-8 mx-auto" /></td>
                        <td className="py-4 px-3"><div className="h-5 bg-slate-200 rounded-full w-16" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                        <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded w-20" /></td>
                        <td className="py-4 px-3"><div className="h-5 bg-slate-200 rounded-full w-16" /></td>
                        <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded w-6 mx-auto" /></td>
                      </tr>
                    ))
                  ) : loadError ? (
                    <tr>
                      <td colSpan={11} className="py-12 px-6 text-center">
                        <p className="text-xs font-semibold text-rose-600">{loadError}</p>
                        <button
                          type="button"
                          onClick={fetchOrganizations}
                          className="mt-3 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Retry
                        </button>
                      </td>
                    </tr>
                  ) : filteredOrgs.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-14 px-6 text-center">
                        <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700">No organizations found</p>
                        <p className="text-xs text-slate-400 mt-0.5">Try adjusting your search or filters.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredOrgs.map((org) => {
                      const isSelected = selectedOrg?.id === org.id;
                      const isRowChecked = selectedIds.includes(org.id);

                      return (
                        <tr
                          key={org.id}
                          onClick={() => openOrgDrawer(org.id, org)}
                          className={`hover:bg-slate-50/90 transition cursor-pointer group ${isRowChecked ? 'bg-sky-50/50' : isSelected ? 'bg-cyan-50/50' : ''
                            }`}
                        >
                          <td className="p-4" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${org.name}`}
                              checked={isRowChecked}
                              onChange={() => toggleSelectOrg(org.id)}
                              className="w-4 h-4 rounded border-slate-300 text-sky-600 accent-sky-600 focus:ring-sky-500 cursor-pointer"
                            />
                          </td>
                          <td className="py-4 px-3">
                            <div className="flex items-center gap-2.5 min-w-0 max-w-[220px]">
                              <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                                {org.name
                                  .split(' ')
                                  .map((w) => w[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <span
                                title={org.name}
                                className="font-bold text-slate-900 group-hover:text-blue-600 transition truncate"
                              >
                                {org.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-3 text-slate-600">{org.adminName}</td>
                          <td className="py-4 px-3">
                            <span className="font-semibold text-slate-800">
                              {org.tier}
                            </span>
                          </td>
                          <td className="py-4 px-3 text-center font-bold text-slate-800 tabular-nums">{org.usersCount}</td>
                          <td className="py-4 px-3 text-center font-bold text-slate-800 tabular-nums">{org.startupsCount}</td>
                          <td className="py-4 px-3">
                            {org.paymentStatus === 'Paid' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                                <CheckCircle2 className="w-3 h-3" />
                                Paid
                              </span>
                            )}
                            {org.paymentStatus === 'Overdue' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[11px]">
                                <AlertTriangle className="w-3 h-3" />
                                Overdue
                              </span>
                            )}
                            {org.paymentStatus === 'Suspended' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[11px]">
                                <XCircle className="w-3 h-3" />
                                Suspended
                              </span>
                            )}
                            {org.paymentStatus === 'Pending' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">
                                <Clock className="w-3 h-3" />
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-3 text-slate-600 tabular-nums">{org.lastPayment}</td>
                          <td className="py-4 px-3 text-slate-600 tabular-nums">{org.nextBilling}</td>
                          <td className="py-4 px-3">
                            {org.status === 'Active' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Active
                              </span>
                            )}
                            {org.status === 'Suspended' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[11px]">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                Suspended
                              </span>
                            )}
                            {org.status === 'Blocked' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[11px]">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                Blocked
                              </span>
                            )}
                          </td>
                          <td
                            data-kebab-root
                            className="py-4 px-4 text-right relative"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openOrgDrawer(org.id, org)}
                                title="View organization"
                                aria-label={`View ${org.name}`}
                                className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setOpenKebabId(openKebabId === org.id ? null : org.id)}
                                title="More actions"
                                aria-label={`More actions for ${org.name}`}
                                className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {openKebabId === org.id && (
                              <div className="absolute right-4 top-12 z-30 w-40 bg-white rounded-xl border border-slate-200 shadow-lg py-1 text-left text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenKebabId(null);
                                    openOrgDrawer(org.id, org);
                                    setShowTierSelector(true);
                                  }}
                                  className="w-full px-3 py-2 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Sliders className="w-3.5 h-3.5 text-slate-400" />
                                  <span>Edit Tier</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenKebabId(null);
                                    if (org.status === 'Blocked') {
                                      setConfirmState({
                                        title: `Unblock ${org.name}?`,
                                        message: 'Restore access for this organization?',
                                        confirmLabel: 'Unblock',
                                        onConfirm: async () => {
                                          await runDrawerAction(org.id, 'toggle_block');
                                          setConfirmState(null);
                                        },
                                      });
                                    } else {
                                      setBlockReasonInput('');
                                      setBlockModal({ ids: [org.id], name: org.name });
                                    }
                                  }}
                                  className={`w-full px-3 py-2 font-medium flex items-center gap-2 cursor-pointer ${
                                    org.status === 'Blocked'
                                      ? 'hover:bg-emerald-50 text-emerald-700'
                                      : 'hover:bg-rose-50 text-rose-600'
                                  }`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{org.status === 'Blocked' ? 'Unblock' : 'Block'}</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Footer / Pagination Controls */}
            <div className="p-4 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <span className="text-slate-500 tabular-nums">
                {totalCount === 0
                  ? 'Showing 0 organizations'
                  : `Showing ${(page - 1) * limit + 1}-${Math.min(page * limit, totalCount)} of ${totalCount} organizations`}
              </span>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-slate-600">
                  <span>Rows</span>
                  <div className="relative">
                    <select
                      value={limit}
                      onChange={(e) => {
                        setLimit(Number(e.target.value));
                        setPage(1);
                      }}
                      className="appearance-none pl-2 pr-6 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-xs focus:outline-none cursor-pointer"
                    >
                      <option value={10}>10 per page</option>
                      <option value={25}>25 per page</option>
                      <option value={50}>50 per page</option>
                      <option value={100}>100 per page</option>
                    </select>
                    <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {(() => {
                  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
                  return (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        Previous
                      </button>
                      <span className="px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-300 text-blue-600 font-bold text-xs tabular-nums">
                        {page} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Add Organization Drawer */}
      <AddOrganizationDrawer
        isOpen={isAddOrgOpen}
        onClose={() => setIsAddOrgOpen(false)}
        pricingTiers={pricingTiers}
        onCreated={({ id, name, credentials }) => {
          setIsAddOrgOpen(false);
          setSortBy('recent');
          setPage(1);
          showToast(`Organization "${name}" created.`);
          setCreatedCredentials({
            orgId: id,
            orgName: name,
            email: credentials.email,
            password: credentials.password,
          });
          fetchOrganizations();
        }}
      />

      {/* One-time Credentials Success Dialog */}
      {createdCredentials && (() => {
        const loginUrl =
          typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
        const copyAllText = [
          `Organization: ${createdCredentials.orgName}`,
          `Login URL: ${loginUrl}`,
          `Email: ${createdCredentials.email}`,
          `Password: ${createdCredentials.password}`,
        ].join('\n');

        return (
          <div className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {createdCredentials.orgName} Created
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Share these with the organization admin. Password must be changed on first login.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                {[
                  { label: 'Organization Name', value: createdCredentials.orgName, toastMsg: 'Organization name copied' },
                  { label: 'Login URL', value: loginUrl, toastMsg: 'Login URL copied' },
                  { label: 'Email', value: createdCredentials.email, toastMsg: 'Email copied' },
                  { label: 'Password', value: createdCredentials.password, toastMsg: 'Password copied' },
                ].map((item, idx) => (
                  <div
                    key={item.label}
                    className={`flex items-center justify-between gap-2 ${
                      idx > 0 ? 'pt-2 border-t border-slate-200/80' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block">{item.label}</span>
                      <span className="font-semibold text-slate-900 truncate block tabular-nums">
                        {item.value}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(item.value);
                        showToast(item.toastMsg);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(copyAllText);
                      showToast('All credentials copied');
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy all</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      exportArba360Pdf({
                        title: `${createdCredentials.orgName} Onboarding`,
                        subtitle: 'Super Admin Provisioning Summary',
                        columns: ['Organization', 'Login URL', 'Admin Email', 'Temporary Password'],
                        rows: [
                          [
                            createdCredentials.orgName,
                            loginUrl,
                            createdCredentials.email,
                            createdCredentials.password,
                          ],
                        ],
                        fileName: `arba360-${createdCredentials.orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-onboarding.pdf`,
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const newId = createdCredentials.orgId;
                    setCreatedCredentials(null);
                    openOrgDrawer(newId);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                >
                  Done &amp; Open
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Floating Bottom-Center Bulk Action Bar */}
      <div
        aria-hidden={selectedIds.length === 0}
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-40 transition-all duration-200 ${
          selectedIds.length > 0
            ? 'translate-y-0 opacity-100'
            : 'translate-y-6 opacity-0 pointer-events-none'
        }`}
      >
        <div className="bg-slate-900 text-white rounded-xl shadow-2xl border border-slate-800 px-3 py-2 flex items-center gap-2 text-xs whitespace-nowrap max-w-[calc(100vw-2rem)] overflow-x-auto">
          <span className="font-semibold px-2 tabular-nums">
            {selectedIds.length} selected
          </span>

          <div className="h-5 w-px bg-slate-700" />

          <button
            type="button"
            disabled={Boolean(actionBusy)}
            onClick={() =>
              setConfirmState({
                title: `Unblock ${selectedIds.length} organization${selectedIds.length === 1 ? '' : 's'}?`,
                message: `Restore Active status and dashboard access for ${selectedIds.length} selected organization${selectedIds.length === 1 ? '' : 's'}?`,
                confirmLabel: 'Unblock',
                onConfirm: async () => {
                  setActionBusy('bulk_unblock');
                  try {
                    await patchOrganization({ ids: selectedIds, status: 'Active' });
                    showToast(`Unblocked ${selectedIds.length} organization(s)`);
                    setSelectedIds([]);
                    setConfirmState(null);
                    fetchOrganizations();
                  } catch (err: any) {
                    showToast(err?.message || 'Failed to update', 'error');
                  } finally {
                    setActionBusy(null);
                  }
                },
              })
            }
            className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {actionBusy === 'bulk_unblock' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>Unblock</span>
          </button>

          <button
            type="button"
            disabled={Boolean(actionBusy)}
            onClick={() => {
              setBlockReasonInput('');
              setBlockModal({
                ids: selectedIds,
                name: `${selectedIds.length} organization${selectedIds.length === 1 ? '' : 's'}`,
                isBulk: true,
              });
            }}
            className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {actionBusy === 'bulk_block' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Ban className="w-3.5 h-3.5" />
            )}
            <span>Block</span>
          </button>

          <button
            type="button"
            disabled={Boolean(exportingType)}
            onClick={handleExportCsv}
            className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {exportingType ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export selected</span>
          </button>

          <button
            type="button"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={() => setSelectedIds([])}
            className="h-9 w-9 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white inline-flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[70] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
            }`}
        >
          <span>{toast.message}</span>
        </div>
      )}

      {/* Block Reason Modal */}
      {blockModal && (
        <div
          onClick={() => setBlockModal(null)}
          className="fixed inset-0 z-[65] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = blockReasonInput.trim();
              if (!reason) return;
              setActionBusy('block_org');
              try {
                if (blockModal.isBulk) {
                  await patchOrganization({
                    ids: blockModal.ids,
                    status: 'Blocked',
                    reason,
                  });
                  showToast(`Blocked ${blockModal.ids.length} organization(s)`);
                  setSelectedIds([]);
                  fetchOrganizations();
                } else {
                  await runDrawerAction(blockModal.ids[0], 'toggle_block', { reason });
                }
                setBlockModal(null);
                setBlockReasonInput('');
              } catch (err: any) {
                showToast(err?.message || 'Failed to block organization', 'error');
              } finally {
                setActionBusy(null);
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Block {blockModal.name}?</h3>
            <p className="text-slate-600 leading-relaxed">
              This will immediately sign out and block dashboard access for all users in this organization.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                placeholder="Enter reason for blocking..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-rose-500 resize-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBlockModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(actionBusy) || !blockReasonInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {actionBusy === 'block_org' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          onClick={() => setConfirmState(null)}
          className="fixed inset-0 z-[65] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">{confirmState.title}</h3>
            <p className="text-slate-600 leading-relaxed">{confirmState.message}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(actionBusy)}
                onClick={confirmState.onConfirm}
                className={`px-3.5 py-2 rounded-xl text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${confirmState.destructive
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                  }`}
              >
                {actionBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmState.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Organization Details Right Slide-over Drawer */}
      {drawerOrgId && (
        <div
          onClick={closeOrgDrawer}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end transition-opacity"
        >
          <div
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={selectedOrg ? `${selectedOrg.name} details` : 'Organization details'}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-[560px] h-full shadow-2xl border-l border-slate-200/90 sm:rounded-l-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200 focus:outline-none"
          >
            {/* Sticky Header */}
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-5 sm:px-6 py-4 space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-3">
                {selectedOrg ? (
                  <div className="flex items-center gap-3.5 min-w-0">
                    {selectedOrg.logo ? (
                      <img
                        src={selectedOrg.logo}
                        alt={selectedOrg.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0 shadow-xs"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-500 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
                        {selectedOrg.name
                          .split(' ')
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
                        {selectedOrg.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            selectedOrg.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : selectedOrg.status === 'Suspended'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              selectedOrg.status === 'Active'
                                ? 'bg-emerald-500'
                                : selectedOrg.status === 'Suspended'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                          />
                          {selectedOrg.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                          {selectedOrg.planDisplayName || selectedOrg.tier}
                        </span>
                        {selectedOrg.website && (
                          <a
                            href={selectedOrg.website}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline ml-0.5"
                          >
                            <Globe className="w-3 h-3" />
                            <span>Website</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-400">Organization Details</span>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedOrg && (
                    <button
                      type="button"
                      onClick={() => setIsDrawerEditing((v) => !v)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isDrawerEditing
                          ? 'bg-slate-900 text-white hover:bg-slate-800'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isDrawerEditing ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </>
                      ) : (
                        <>
                          <Pencil className="w-3.5 h-3.5 text-slate-500" />
                          <span>Edit</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Close drawer"
                    onClick={closeOrgDrawer}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selectedOrg?.status === 'Blocked' && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Organization Blocked: </span>
                    <span>{selectedOrg.blockReason || 'Access restricted by Super Admin.'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
              {drawerLoading && !selectedOrg ? (
                <div className="space-y-4 animate-pulse py-2">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="h-20 bg-slate-100 rounded-xl" />
                    <div className="h-20 bg-slate-100 rounded-xl" />
                    <div className="h-20 bg-slate-100 rounded-xl" />
                  </div>
                  <div className="h-28 bg-slate-100 rounded-xl" />
                  <div className="h-36 bg-slate-100 rounded-xl" />
                  <div className="h-32 bg-slate-100 rounded-xl" />
                </div>
              ) : drawerError && !selectedOrg ? (
                <div className="py-16 text-center space-y-3">
                  <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">{drawerError}</p>
                  <button
                    type="button"
                    onClick={() => fetchOrgDetails(drawerOrgId)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : selectedOrg ? (
                <>
                  {/* Edit Mode Controls */}
                  {isDrawerEditing && (
                    <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-3 text-xs">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                        Manage Organization
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <select
                          value={pendingTier}
                          onChange={(e) => setPendingTier(e.target.value as any)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800"
                        >
                          <option value="Free Tier">Free Tier</option>
                          <option value="Pro">Pro</option>
                          <option value="Enterprise">Enterprise</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: `Change tier to ${pendingTier}?`,
                              message: `Update ${selectedOrg.name}'s subscription tier to ${pendingTier}?`,
                              confirmLabel: 'Confirm Tier Change',
                              onConfirm: async () => {
                                await runDrawerAction(selectedOrg.id, 'change_tier', {
                                  tier: pendingTier,
                                });
                                setConfirmState(null);
                              },
                            })
                          }
                          className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Extend Trial by 14 Days?',
                              message: `Extend ${selectedOrg.name}'s trial end date by 14 days?`,
                              confirmLabel: 'Extend +14 Days',
                              onConfirm: async () => {
                                await runDrawerAction(selectedOrg.id, 'extend_trial');
                                setConfirmState(null);
                              },
                            })
                          }
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                        >
                          Extend Trial (+14d)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Send Payment Reminder?',
                              message: `Send a reminder for the latest unpaid invoice to ${selectedOrg.billingEmail || selectedOrg.adminEmail || 'this organization'}?`,
                              confirmLabel: 'Send Reminder',
                              onConfirm: async () => {
                                await runDrawerAction(selectedOrg.id, 'send_reminder');
                                setConfirmState(null);
                              },
                            })
                          }
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>Send Reminder</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleBlock}
                          className={`h-8 px-3 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            selectedOrg.status === 'Blocked'
                              ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                              : 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{selectedOrg.status === 'Blocked' ? 'Unblock' : 'Block'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 3 Stat Cards */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 shadow-2xs">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Users
                      </p>
                      <p className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                        {selectedOrg.usersCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 shadow-2xs">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Startups
                      </p>
                      <p className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                        {selectedOrg.startupsCount}
                        <span className="text-xs font-medium text-slate-400">
                          /{selectedOrg.maxStartups}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 shadow-2xs">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Monthly Cost
                      </p>
                      <p className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                        ₹{Math.round(selectedOrg.cost * 83).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Contact Card */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Contact
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-400">Admin</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {selectedOrg.adminName || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Email</p>
                        {selectedOrg.adminEmail ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(selectedOrg.adminEmail);
                              showToast(`Copied ${selectedOrg.adminEmail}`);
                            }}
                            className="font-semibold text-slate-900 hover:text-blue-600 inline-flex items-center gap-1.5 mt-0.5 group cursor-pointer truncate max-w-full"
                            title="Copy email"
                          >
                            <span className="truncate">{selectedOrg.adminEmail}</span>
                            <Copy className="w-3 h-3 text-slate-400 group-hover:text-blue-600 shrink-0" />
                          </button>
                        ) : (
                          <p className="text-slate-400 mt-0.5">—</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Phone</p>
                        <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {selectedOrg.phone || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Address</p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {selectedOrg.address || '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Subscription Card */}
                  {(() => {
                    const pct =
                      selectedOrg.maxStartups > 0
                        ? Math.min(100, Math.round((selectedOrg.startupsCount / selectedOrg.maxStartups) * 100))
                        : 0;
                    return (
                      <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3.5">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Subscription
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-[11px] text-slate-400">Plan</p>
                            <p className="font-semibold text-slate-900 mt-0.5">
                              {selectedOrg.planDisplayName || `${selectedOrg.tier} Tier`}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Billing Email</p>
                            <p className="font-semibold text-slate-900 mt-0.5 truncate">
                              {selectedOrg.billingEmail || '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Trial</p>
                            <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                              {selectedOrg.trialDaysLeft === null || selectedOrg.trialDaysLeft === undefined
                                ? 'None'
                                : selectedOrg.trialDaysLeft > 0
                                  ? `${selectedOrg.trialDaysLeft} Days Left`
                                  : 'Expired'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Next Billing</p>
                            <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                              {selectedOrg.nextBilling || '—'}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex justify-between text-xs font-medium text-slate-600 tabular-nums">
                            <span>Startups Usage</span>
                            <span>
                              {selectedOrg.startupsCount} / {selectedOrg.maxStartups} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 rounded-full transition-all"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Recent Invoices Card */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Recent Invoices
                      </h3>
                      <button
                        type="button"
                        onClick={() => router.push(`/super-admin/invoices?org=${selectedOrg.id}`)}
                        className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        View All →
                      </button>
                    </div>
                    {selectedOrg.invoices.length === 0 ? (
                      <p className="text-xs text-slate-400 py-3 text-center">
                        No invoices recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 text-xs">
                        {selectedOrg.invoices.map((row) => (
                          <div key={row.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 tabular-nums truncate">
                                {row.invoice_number || row.id}
                              </p>
                              <p className="text-[11px] text-slate-400 tabular-nums">{row.date}</p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="font-bold text-slate-900 tabular-nums">
                                ₹{Math.round(Number(row.amount || 0) * 83).toLocaleString('en-IN')}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  row.status.toLowerCase() === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : row.status.toLowerCase() === 'overdue' ||
                                        row.status.toLowerCase() === 'unpaid'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {row.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Activity Log Card (always visible, timeline style) */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Activity Log
                    </h3>
                    {selectedOrg.activityLogs && selectedOrg.activityLogs.length > 0 ? (
                      <div className="relative pl-4 border-l border-slate-200 space-y-3 text-xs">
                        {selectedOrg.activityLogs.map((log) => (
                          <div key={log.id} className="relative">
                            <span className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full bg-blue-500 ring-4 ring-white" />
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-slate-700 font-medium leading-snug">
                                {log.description || log.action}
                              </p>
                              <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                {formatRelativeTime(log.created_at)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No activity recorded yet.</p>
                    )}
                  </div>

                  {/* Internal Notes Card */}
                  <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Internal Notes
                      </h3>
                      <span className="inline-flex items-center gap-1 text-slate-400 text-[11px]">
                        <Lock className="w-3 h-3" />
                        Confidential
                      </span>
                    </div>

                    {isDrawerEditing && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newNoteText}
                          onChange={(e) => setNewNoteText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddNote();
                          }}
                          placeholder="Add private internal note..."
                          className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddNote}
                          disabled={!newNoteText.trim()}
                          className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-xs transition cursor-pointer shrink-0"
                        >
                          Add Note
                        </button>
                      </div>
                    )}

                    {selectedOrg.notes.length === 0 ? (
                      <p className="text-xs text-slate-400">No internal notes yet.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {selectedOrg.notes.map((n, idx) => (
                          <div
                            key={n.id || idx}
                            className="rounded-lg bg-slate-50/80 border border-slate-100 px-3 py-2 text-slate-700"
                          >
                            <p>{n.text}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {n.author} • {n.time || formatRelativeTime(n.created_at)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrganizationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      }
    >
      <OrganizationsPageContent />
    </Suspense>
  );
}
