'use client';

import React, { useState, useEffect, useCallback } from 'react';
import SuperAdminSidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import { supabase } from '@/backend/lib/supabase';
import {
  Search,
  Plus,
  Download,
  Filter,
  MoreHorizontal,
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
  tier: 'Free' | 'Pro' | 'Enterprise';
  cost: number;
  billingEmail: string;
  trialDaysLeft?: number;
  usersCount: number;
  startupsCount: number;
  maxStartups: number;
  paymentStatus: 'Paid' | 'Overdue' | 'Suspended' | 'Pending';
  lastPayment: string;
  nextBilling: string;
  status: 'Active' | 'Blocked' | 'Suspended';
  features: string[];
  invoices: { id: string; date: string; amount: number; status: string }[];
  notes: { text: string; author: string; time: string }[];
}

const fmtDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sortBy, setSortBy] = useState<'recent' | 'name_asc' | 'startups_desc' | 'users_desc'>('recent');
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [newNoteText, setNewNoteText] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [showBlockInput, setShowBlockInput] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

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

      const mapped: Organization[] = (json.data || []).map((r: any) => ({
        id: r.id,
        name: r.name,
        logo: r.logo || '',
        website: r.website || '',
        adminName: r.admin_name || r.name,
        adminEmail: r.admin_email || '',
        phone: r.phone || '',
        address: r.address || '',
        tier: (r.tier || 'Free') as Organization['tier'],
        cost: Number(r.cost || 0),
        billingEmail: r.billing_email || r.admin_email || '',
        usersCount: Number(r.users_count || 0),
        startupsCount: Number(r.startups_count || 0),
        maxStartups: Number(r.max_startups || 20),
        paymentStatus: (r.payment_status || 'Pending') as Organization['paymentStatus'],
        lastPayment: fmtDate(r.last_payment_date),
        nextBilling: fmtDate(r.next_billing_date),
        status: (r.status || 'Active') as Organization['status'],
        features: [],
        invoices: Array.isArray(r.invoices) ? r.invoices : [],
        notes: Array.isArray(r.notes) ? r.notes : [],
      }));

      setOrgs(mapped);
      setTotalCount(Number(json.total || 0));
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load organizations');
      setOrgs([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, tierFilter, statusFilter, paymentFilter, sortBy, page, limit]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchOrganizations();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchOrganizations]);

  const filteredOrgs = orgs;

  const toggleSelectAllOrgs = (checked: boolean) => {
    setSelectedIds(checked ? filteredOrgs.map((o) => o.id) : []);
  };
  const toggleSelectOrg = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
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
    try {
      await patchOrganization({ organization_id: selectedOrg.id, note: text });
      const updated = {
        ...selectedOrg,
        notes: [{ text, author: 'Root Admin', time: 'Just now' }, ...selectedOrg.notes],
      };
      setSelectedOrg(updated);
      setOrgs(orgs.map((o) => (o.id === updated.id ? updated : o)));
      setNewNoteText('');
    } catch (err: any) {
      alert(err?.message || 'Failed to save note');
    }
  };

  const handleToggleBlock = async () => {
    if (!selectedOrg) return;
    const newStatus = (selectedOrg.status === 'Blocked' ? 'Active' : 'Blocked') as Organization['status'];
    try {
      await patchOrganization({ organization_id: selectedOrg.id, status: newStatus });
      const updated = { ...selectedOrg, status: newStatus };
      setSelectedOrg(updated);
      setOrgs(orgs.map((o) => (o.id === updated.id ? updated : o)));
      setShowBlockInput(false);
      setBlockReason('');
    } catch (err: any) {
      alert(err?.message || 'Failed to update status');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Left Sidebar */}
      <SuperAdminSidebar />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <SuperAdminTopHeader
          title="Organizations Directory"
          subtitle="Manage tenant incubators, subscription tiers, and billing health."
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search by org name, admin email..."
        />

        {/* Inner Content Area */}
        <main className="px-4 sm:px-6 lg:px-8 py-6 space-y-5 flex-1">
          {/* Action Bar */}
          <div className="flex items-center justify-between gap-4 flex-wrap">
            {selectedIds.length > 0 ? (
              <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs">
                <span className="font-semibold text-sky-900 tabular-nums">
                  {selectedIds.length} selected
                </span>
                <span className="text-sky-300">|</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await patchOrganization({ ids: selectedIds, status: 'Active' });
                      setSelectedIds([]);
                      fetchOrganizations();
                    } catch (err: any) {
                      alert(err?.message || 'Failed to update');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-semibold hover:bg-emerald-50 transition cursor-pointer"
                >
                  Set Active
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await patchOrganization({ ids: selectedIds, status: 'Suspended' });
                      setSelectedIds([]);
                      fetchOrganizations();
                    } catch (err: any) {
                      alert(err?.message || 'Failed to update');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-50 transition cursor-pointer"
                >
                  Suspend
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 py-1 text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={() => alert('New organization modal')}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white text-xs font-semibold shadow-2xs flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ml-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Organization</span>
            </button>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by org name, admin email..."
                  className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500 transition"
                />
              </div>

              {/* Tier Filter */}
              <div className="relative">
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="All">Tier: All (Free/Pro/Enterprise)</option>
                  <option value="Free">Tier: Free</option>
                  <option value="Pro">Tier: Pro</option>
                  <option value="Enterprise">Tier: Enterprise</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none cursor-pointer"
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
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="All">Payment: All</option>
                  <option value="Paid">Payment: Paid</option>
                  <option value="Overdue">Payment: Overdue</option>
                  <option value="Suspended">Payment: Suspended</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center gap-3 self-end md:self-auto">
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as any);
                    setPage(1);
                  }}
                  className="appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="recent">Sort: Recent</option>
                  <option value="name_asc">Sort: Name (A–Z)</option>
                  <option value="startups_desc">Sort: Most Startups</option>
                  <option value="users_desc">Sort: Most Users</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              <button
                onClick={() => alert('Exporting organizations to CSV...')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:border-slate-300 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Organizations Data Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-h-[65vh]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/80 text-slate-500 font-medium text-xs">
                  <tr>
                    <th className="p-4 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all organizations"
                        checked={filteredOrgs.length > 0 && selectedIds.length === filteredOrgs.length}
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
                        onClick={() => setSelectedOrg(org)}
                        className={`hover:bg-slate-50/90 transition cursor-pointer group ${
                          isRowChecked ? 'bg-sky-50/50' : isSelected ? 'bg-cyan-50/50' : ''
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
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                              {org.name
                                .split(' ')
                                .map((w) => w[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <span className="font-bold text-slate-900 group-hover:text-blue-600 transition truncate">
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
                        <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => setSelectedOrg(org)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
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

      {/* Organization Details Right Slide-over Drawer matching image */}
      {selectedOrg && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-[760px] h-full shadow-2xl border-l border-slate-200/90 flex flex-col justify-between overflow-y-auto p-7 sm:p-8 space-y-5 animate-in slide-in-from-right duration-200">
            {/* Top Close Button */}
            <div className="flex justify-end">
              <button
                onClick={() => setSelectedOrg(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Header: Logo, Name, Status, Website */}
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#0f172a] flex items-center justify-center text-cyan-400 p-2 shrink-0 shadow-md">
                <svg className="w-9 h-9" viewBox="0 0 32 32" fill="none">
                  <rect x="5" y="5" width="14" height="14" rx="4" stroke="#2563eb" strokeWidth="3" />
                  <rect x="13" y="13" width="14" height="14" rx="4" stroke="#06b6d4" strokeWidth="3" />
                </svg>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                    {selectedOrg.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                    ● Active Tenant • Health 99%
                  </span>
                </div>

                <a
                  href={selectedOrg.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <span>{selectedOrg.website}</span>
                  <span className="text-[10px]">↗</span>
                </a>
              </div>
            </div>

            {/* 2-Column Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-700 pt-1">
              <div className="space-y-1.5">
                <p>Admin Name: <span className="font-semibold text-slate-900">{selectedOrg.adminName}</span></p>
                <div className="flex items-center gap-1.5">
                  <span>Email:</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedOrg.adminEmail);
                      alert('Copied email: ' + selectedOrg.adminEmail);
                    }}
                    className="font-semibold text-slate-900 hover:text-cyan-600 flex items-center gap-1 group"
                    title="Click to copy email"
                  >
                    <span>{selectedOrg.adminEmail}</span>
                    <Copy className="w-3 h-3 text-slate-400 group-hover:text-cyan-600" />
                  </button>
                </div>
                <p>Contact Person: <span className="font-semibold text-slate-900">Alex Vance</span></p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span>Phone:</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedOrg.phone);
                      alert('Copied phone: ' + selectedOrg.phone);
                    }}
                    className="font-semibold text-slate-900 hover:text-cyan-600 flex items-center gap-1 group"
                    title="Click to copy phone"
                  >
                    <span>{selectedOrg.phone}</span>
                    <Copy className="w-3 h-3 text-slate-400 group-hover:text-cyan-600" />
                  </button>
                </div>
                <p>Address: <span className="font-semibold text-slate-900">{selectedOrg.address}</span></p>
              </div>
            </div>

            {/* Action Buttons Toolbar (2 Rows) */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => alert(`Upgrading ${selectedOrg.name} to Pro`)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white font-bold text-xs shadow-xs transition"
                >
                  Upgrade to Pro / Change Tier
                </button>

                <button
                  onClick={() => alert(`Payment reminder email sent to ${selectedOrg.billingEmail}`)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>Send Payment Reminder</span>
                </button>

                <button
                  onClick={() => alert('View invoices modal')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>View Invoices</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => alert('View activity log')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition"
                >
                  <span>↺</span>
                  <span>View Activity Log</span>
                </button>

                <button
                  onClick={() => alert('Trial extended by 14 days')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition"
                >
                  Extend Trial (+14 Days)
                </button>

                <button
                  onClick={handleToggleBlock}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 text-rose-600 font-semibold text-xs flex items-center gap-1.5 transition"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{selectedOrg.status === 'Blocked' ? 'Unblock Organization' : 'Block Organization'}</span>
                </button>
              </div>
            </div>

            {/* Current Subscription Plan Card */}
            <div className="rounded-2xl border border-blue-200/90 bg-slate-50/60 p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Current Subscription Plan</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-xs font-semibold">
                  Tier: Incubator Pro Tier
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                <p>Monthly Cost: <span className="font-bold text-slate-900">${selectedOrg.cost}.00/mo</span></p>
                <p>Billing Email: <span className="font-bold text-slate-900">{selectedOrg.billingEmail}</span></p>
                <p>Trial Remaining: <span className="font-bold text-slate-900">12 Days Left</span></p>
              </div>

              {/* Quota Progress Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Startups Usage: 64 of 100 Startups (64%)</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    style={{ width: '64%' }}
                    className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 rounded-full"
                  />
                </div>
              </div>

              {/* 6 Features Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {[
                  '1-on-1 Mentorship CRM',
                  'Custom Subdomain',
                  'Demo Day Investor Portal',
                  'Automated Stripe Billing',
                  'Data Export & Analytics',
                  'Priority Support',
                ].map((feat) => (
                  <span
                    key={feat}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-slate-700 text-[11px] font-medium flex items-center gap-1.5 shadow-2xs"
                  >
                    <Check className="w-3 h-3 text-cyan-600 stroke-[3]" />
                    <span className="truncate">{feat}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Recent Invoices Table (Last 5 Billing Cycles) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Invoices (Last 5 Billing Cycles)</h3>
                <button
                  onClick={() => alert('View all invoices')}
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <span>View All Invoices</span>
                  <span>→</span>
                </button>
              </div>

              <div className="border border-slate-200/90 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {[
                      { id: '#INV-2026-09', date: 'Sep 12, 2026', amount: '$499.00' },
                      { id: '#INV-2026-08', date: 'Aug 12, 2026', amount: '$499.00' },
                      { id: '#INV-2026-07', date: 'Jul 12, 2026', amount: '$499.00' },
                      { id: '#INV-2026-06', date: 'Jun 12, 2026', amount: '$499.00' },
                      { id: '#INV-2026-05', date: 'May 12, 2026', amount: '$499.00' },
                    ].map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-4 font-bold text-slate-900">{row.id}</td>
                        <td className="py-2.5 px-4 text-slate-600">{row.date}</td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">{row.amount}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                            Paid
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            onClick={() => alert(`Downloading ${row.id}`)}
                            className="text-slate-600 hover:text-blue-600 font-semibold inline-flex items-center gap-1"
                          >
                            <span>⤓</span>
                            <span>[Download PDF]</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Internal Admin Notes Section */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-slate-900">Internal Admin Notes</h3>
                <span className="text-slate-400 text-xs">🔒 (Confidential)</span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Add private internal note about this organization..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                />
                <button
                  onClick={handleAddNote}
                  className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer shrink-0"
                >
                  Add Note
                </button>
              </div>

              <p className="text-xs text-slate-700 pt-1">
                <span className="font-semibold text-slate-900">Note: </span>
                Spoke with founder Alex on Sep 10: plans to add 15 new startups next quarter.
                <span className="text-slate-400 ml-1.5">— by Root Admin • 2 days ago</span>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
