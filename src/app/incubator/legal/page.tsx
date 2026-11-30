'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { DashboardLayout } from '@/frontend/components/layouts/DashboardLayout';
import { Modal } from '@/frontend/components/ui/Modal';
import { useAuth } from '@/frontend/context/AuthContext';
import { apiClient } from '@/services/apiClient';
import {
  Scale,
  FileText,
  ShieldCheck,
  Copyright,
  Award,
  Search,
  Plus,
  Eye,
  Download,
  Trash2,
  Upload,
  Loader2,
  Calendar,
  Building2,
  Globe,
  Image as ImageIcon,
} from 'lucide-react';

type LegalTab = 'mou' | 'policy' | 'copyright' | 'trademark';

interface LegalDocument {
  id: string;
  incubator_id: string;
  startup_id?: string | null;
  type: LegalTab;
  title: string;
  party_name?: string | null;
  status: string;
  file_url?: string | null;
  start_date?: string | null;
  expiry_date?: string | null;
  reg_number?: string | null;
  created_at: string;
}

interface StartupOption {
  id: string;
  name: string;
}

const TABS: Array<{ id: LegalTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'mou', label: 'MOUs', icon: FileText },
  { id: 'policy', label: 'Policies', icon: ShieldCheck },
  { id: 'copyright', label: 'Copyright', icon: Copyright },
  { id: 'trademark', label: 'Trademark', icon: Award },
];

const POLICY_TYPES = ['Privacy Policy', 'Terms & Conditions', 'Refund Policy', 'Code of Conduct'] as const;
const WORK_TYPES = ['Software', 'Content', 'Design', 'Other'] as const;

const STATUS_FILTERS: Record<LegalTab, string[]> = {
  mou: ['all', 'Draft', 'Signed', 'Expired'],
  policy: ['all', 'Published', 'Draft'],
  copyright: ['all', 'Not filed', 'Applied', 'Registered'],
  trademark: ['all', 'Not filed', 'Applied', 'Registered', 'Expired'],
};

function getStatusBadge(status: string) {
  const s = (status || '').toLowerCase();
  if (s === 'signed' || s === 'registered' || s === 'published') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s === 'expired') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (s === 'applied' || s === 'draft') {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function formatDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function parseTrademarkMeta(partyName?: string | null): { tmClass: string; logoUrl: string | null } {
  if (!partyName) return { tmClass: '—', logoUrl: null };
  try {
    const parsed = JSON.parse(partyName);
    return {
      tmClass: parsed.tmClass || '—',
      logoUrl: parsed.logoUrl || null,
    };
  } catch {
    return { tmClass: partyName, logoUrl: null };
  }
}

function LegalPageContent() {
  const { organization, user } = useAuth();
  const [activeTab, setActiveTab] = useState<LegalTab>('mou');
  const [docs, setDocs] = useState<LegalDocument[]>([]);
  const [startups, setStartups] = useState<StartupOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Shared Add Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Shared + Tab-specific form fields
  const [title, setTitle] = useState('');
  const [partyName, setPartyName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [status, setStatus] = useState('Draft');
  const [startupId, setStartupId] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  // Policy fields
  const [policyType, setPolicyType] = useState<string>(POLICY_TYPES[0]);
  const [policyVersion, setPolicyVersion] = useState('v1.0');
  const [policyMode, setPolicyMode] = useState<'editor' | 'pdf'>('editor');
  const [policyContent, setPolicyContent] = useState('');
  const [showOnPublic, setShowOnPublic] = useState(true);

  // Copyright / Trademark fields
  const [workType, setWorkType] = useState<string>(WORK_TYPES[0]);
  const [tmClass, setTmClass] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const getOrgId = () =>
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null);

  const startupMap = useMemo(() => {
    const m = new Map<string, string>();
    startups.forEach((s) => m.set(s.id, s.name));
    return m;
  }, [startups]);

  const fetchStartupsList = useCallback(async () => {
    const orgId = getOrgId();
    if (!orgId) return;
    try {
      const res = await apiClient.get('/startups', {
        headers: { 'x-org-id': orgId },
        params: { org_id: orgId, page: 1, limit: 200 },
      });
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setStartups(
        list.map((s: any) => ({
          id: s.id,
          name: s.startup_name || s.name || 'Startup',
        }))
      );
    } catch {
      // Ignore quietly
    }
  }, [organization?.id, (user as any)?.organization_id]);

  const fetchDocs = useCallback(async () => {
    const orgId = getOrgId();
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.get('/incubator/legal', {
        headers: { 'x-org-id': orgId },
        params: {
          org_id: orgId,
          type: activeTab,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: searchQuery.trim() || undefined,
        },
      });
      setDocs(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error('Failed to fetch legal documents:', err);
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, organization?.id, (user as any)?.organization_id, statusFilter, searchQuery]);

  useEffect(() => {
    fetchStartupsList();
  }, [fetchStartupsList]);

  useEffect(() => {
    const t = setTimeout(() => fetchDocs(), 200);
    return () => clearTimeout(t);
  }, [fetchDocs]);

  const handleTabChange = (tab: LegalTab) => {
    setActiveTab(tab);
    setStatusFilter('all');
    setSearchQuery('');
  };

  const resetForm = (tab: LegalTab = activeTab) => {
    setTitle('');
    setPartyName('');
    setStartDate('');
    setExpiryDate('');
    setStartupId('');
    setRegNumber('');
    setPdfFile(null);
    setPolicyType(POLICY_TYPES[0]);
    setPolicyVersion('v1.0');
    setPolicyMode('editor');
    setPolicyContent('');
    setShowOnPublic(true);
    setWorkType(WORK_TYPES[0]);
    setTmClass('');
    setLogoFile(null);
    setFormError(null);
    if (tab === 'mou') setStatus('Draft');
    else if (tab === 'policy') setStatus('Published');
    else setStatus('Not filed');
  };

  const uploadSingleFile = async (orgId: string, file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append('upload_only', 'true');
    fd.append('file', file);
    const res = await apiClient.post('/incubator/legal', fd, {
      headers: {
        'x-org-id': orgId,
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data?.file_url || null;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const orgId = getOrgId();
    if (!orgId) {
      setFormError('Organization ID not found');
      return;
    }

    const effectiveTitle = activeTab === 'policy' ? (title.trim() || policyType) : title.trim();
    if (!effectiveTitle) {
      setFormError('Title is required');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      const fd = new FormData();
      fd.append('type', activeTab);
      fd.append('title', effectiveTitle);

      if (activeTab === 'mou') {
        fd.append('party_name', partyName.trim());
        fd.append('status', status);
        if (startDate) fd.append('start_date', startDate);
        if (expiryDate) fd.append('expiry_date', expiryDate);
        if (pdfFile) fd.append('file', pdfFile);
      } else if (activeTab === 'policy') {
        fd.append('party_name', policyType);
        fd.append('reg_number', policyVersion.trim() || 'v1.0');
        fd.append('status', showOnPublic ? 'Published' : 'Draft');
        fd.append('start_date', new Date().toISOString().split('T')[0]);
        if (policyMode === 'pdf' && pdfFile) {
          fd.append('file', pdfFile);
        } else if (policyMode === 'editor' && policyContent.trim()) {
          const textBlob = new Blob([policyContent.trim()], { type: 'text/plain' });
          const textFile = new File([textBlob], `${effectiveTitle.replace(/\s+/g, '_')}.txt`, {
            type: 'text/plain',
          });
          fd.append('file', textFile);
        }
      } else if (activeTab === 'copyright') {
        fd.append('party_name', workType);
        if (startupId) fd.append('startup_id', startupId);
        if (regNumber.trim()) fd.append('reg_number', regNumber.trim());
        if (startDate) fd.append('start_date', startDate);
        fd.append('status', status);
        if (pdfFile) fd.append('file', pdfFile);
      } else if (activeTab === 'trademark') {
        let logoUrl: string | null = null;
        if (logoFile) {
          logoUrl = await uploadSingleFile(orgId, logoFile);
        }
        fd.append('party_name', JSON.stringify({ tmClass: tmClass.trim() || '—', logoUrl }));
        if (startupId) fd.append('startup_id', startupId);
        if (regNumber.trim()) fd.append('reg_number', regNumber.trim());
        if (startDate) fd.append('start_date', startDate);
        fd.append('status', status);
        if (pdfFile) fd.append('file', pdfFile);
      }

      await apiClient.post('/incubator/legal', fd, {
        headers: {
          'x-org-id': orgId,
          'Content-Type': 'multipart/form-data',
        },
      });

      resetForm();
      setIsAddOpen(false);
      fetchDocs();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save record');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePolicyPublic = async (doc: LegalDocument) => {
    const orgId = getOrgId();
    if (!orgId) return;
    const nextStatus = doc.status === 'Published' ? 'Draft' : 'Published';
    setTogglingId(doc.id);
    setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, status: nextStatus } : d)));
    try {
      await apiClient.patch(
        '/incubator/legal',
        { id: doc.id, status: nextStatus },
        { headers: { 'x-org-id': orgId } }
      );
    } catch {
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, status: doc.status } : d)));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const orgId = getOrgId();
    if (!orgId) return;
    setDeletingId(id);
    try {
      await apiClient.delete('/incubator/legal', {
        headers: { 'x-org-id': orgId },
        params: { id, org_id: orgId },
      });
      setDocs((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error('Failed to delete legal document:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const addButtonLabel =
    activeTab === 'mou'
      ? 'Add MOU'
      : activeTab === 'policy'
        ? 'Add Policy'
        : activeTab === 'copyright'
          ? 'Add Copyright'
          : 'Add Trademark';

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Legal' }]}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600">
              <Scale className="w-4.5 h-4.5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Legal &amp; Compliance</h1>
              <p className="text-sm text-slate-500">
                Manage MOUs, incubator policies, and intellectual property records.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetForm(activeTab);
              setIsAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{addButtonLabel}</span>
          </button>
        </div>

        {/* Modern Tabs */}
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto max-w-full">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Search & Status Filter Bar */}
        <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${TABS.find((t) => t.id === activeTab)?.label.toLowerCase()}...`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {STATUS_FILTERS[activeTab].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Content List / Cards / Empty State */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Loading records...</span>
          </div>
        ) : docs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-3">
              {(() => {
                const Icon = TABS.find((t) => t.id === activeTab)?.icon || FileText;
                return <Icon className="w-6 h-6" />;
              })()}
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              No {TABS.find((t) => t.id === activeTab)?.label.toLowerCase()} found
            </h2>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1.5">
              {searchQuery || statusFilter !== 'all'
                ? 'Try adjusting your search or status filter.'
                : `Get started by adding your first ${activeTab === 'mou' ? 'MOU' : activeTab}.`}
            </p>
            {!searchQuery && statusFilter === 'all' && (
              <button
                type="button"
                onClick={() => {
                  resetForm(activeTab);
                  setIsAddOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{addButtonLabel}</span>
              </button>
            )}
          </div>
        ) : activeTab === 'policy' ? (
          /* Policies Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {docs.map((doc) => {
              const isPublic = doc.status === 'Published';
              return (
                <div
                  key={doc.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between gap-4 hover:border-blue-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4.5 h-4.5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{doc.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {doc.party_name || 'Policy'} • {doc.reg_number || 'v1.0'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Last updated: {formatDate(doc.start_date || doc.created_at)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                        doc.status
                      )}`}
                    >
                      {doc.status}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={togglingId === doc.id}
                      onClick={() => handleTogglePolicyPublic(doc)}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <span
                        className={`w-8 h-4.5 rounded-full transition-colors p-0.5 flex items-center ${
                          isPublic ? 'bg-blue-600 justify-end' : 'bg-slate-200 justify-start'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                      </span>
                      <Globe className={`w-3.5 h-3.5 ${isPublic ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span>Show on public website</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {doc.file_url && (
                        <>
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </a>
                          <a
                            href={doc.file_url}
                            download
                            title="Download"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        disabled={deletingId === doc.id}
                        title="Delete"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {deletingId === doc.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* MOUs / Copyright / Trademark Unified Table */
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {activeTab === 'mou' && (
                      <>
                        <th className="py-3 px-4">Title</th>
                        <th className="py-3 px-4">Party</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Expiry Date</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </>
                    )}
                    {activeTab === 'copyright' && (
                      <>
                        <th className="py-3 px-4">Work Title</th>
                        <th className="py-3 px-4">Startup</th>
                        <th className="py-3 px-4">Work Type</th>
                        <th className="py-3 px-4">Reg Number</th>
                        <th className="py-3 px-4">Filing Date</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </>
                    )}
                    {activeTab === 'trademark' && (
                      <>
                        <th className="py-3 px-4">Mark</th>
                        <th className="py-3 px-4">Startup</th>
                        <th className="py-3 px-4">Class</th>
                        <th className="py-3 px-4">App Number</th>
                        <th className="py-3 px-4">Filing Date</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {docs.map((doc) => {
                    const tmMeta = activeTab === 'trademark' ? parseTrademarkMeta(doc.party_name) : null;
                    const linkedStartupName = doc.startup_id ? startupMap.get(doc.startup_id) || 'Startup' : 'Incubator';

                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                        {activeTab === 'mou' && (
                          <>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                  <FileText className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-semibold text-slate-900">{doc.title}</div>
                                  {doc.start_date && (
                                    <div className="text-[11px] font-normal text-slate-400">
                                      Start: {formatDate(doc.start_date)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              <div className="inline-flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                <span>{doc.party_name || '—'}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                                  doc.status
                                )}`}
                              >
                                {doc.status || 'Draft'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              <div className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                <span>{formatDate(doc.expiry_date)}</span>
                              </div>
                            </td>
                          </>
                        )}

                        {activeTab === 'copyright' && (
                          <>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{doc.title}</td>
                            <td className="py-3.5 px-4 text-slate-600">{linkedStartupName}</td>
                            <td className="py-3.5 px-4 text-slate-600">{doc.party_name || 'Other'}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                              {doc.reg_number || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">{formatDate(doc.start_date)}</td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                                  doc.status
                                )}`}
                              >
                                {doc.status}
                              </span>
                            </td>
                          </>
                        )}

                        {activeTab === 'trademark' && (
                          <>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">
                              <div className="flex items-center gap-2.5">
                                {tmMeta?.logoUrl ? (
                                  <img
                                    src={tmMeta.logoUrl}
                                    alt={doc.title}
                                    className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                    <ImageIcon className="w-4 h-4" />
                                  </div>
                                )}
                                <span>{doc.title}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">{linkedStartupName}</td>
                            <td className="py-3.5 px-4 text-slate-600">{tmMeta?.tmClass || '—'}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                              {doc.reg_number || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">{formatDate(doc.start_date)}</td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                                  doc.status
                                )}`}
                              >
                                {doc.status}
                              </span>
                            </td>
                          </>
                        )}

                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {doc.file_url ? (
                              <>
                                <a
                                  href={doc.file_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="View"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </a>
                                <a
                                  href={doc.file_url}
                                  download
                                  title="Download"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400 px-1.5">No file</span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(doc.id)}
                              disabled={deletingId === doc.id}
                              title="Delete"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {deletingId === doc.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Shared Add Modal */}
        <Modal
          isOpen={isAddOpen}
          onClose={() => !isSubmitting && setIsAddOpen(false)}
          title={addButtonLabel}
          maxWidth="md"
        >
          <form onSubmit={handleCreate} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {formError}
              </div>
            )}

            {activeTab === 'mou' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    MOU Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Co-Incubation Partnership Agreement"
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Party Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="e.g. TechVentures Hub"
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Signed">Signed</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">PDF Document</label>
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 hover:border-blue-400 rounded-xl px-3 py-4 text-xs text-slate-500 cursor-pointer bg-slate-50/50">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>{pdfFile ? pdfFile.name : 'Click to upload PDF file'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </>
            )}

            {activeTab === 'policy' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Policy Type</label>
                    <select
                      value={policyType}
                      onChange={(e) => setPolicyType(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                    >
                      {POLICY_TYPES.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Version</label>
                    <input
                      type="text"
                      value={policyVersion}
                      onChange={(e) => setPolicyVersion(e.target.value)}
                      placeholder="e.g. v1.0"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Title (optional, defaults to policy type)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={policyType}
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700">Policy Content</label>
                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPolicyMode('editor')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          policyMode === 'editor' ? 'bg-white text-blue-600 font-semibold shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Text Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => setPolicyMode('pdf')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          policyMode === 'pdf' ? 'bg-white text-blue-600 font-semibold shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        PDF Upload
                      </button>
                    </div>
                  </div>
                  {policyMode === 'editor' ? (
                    <textarea
                      rows={4}
                      value={policyContent}
                      onChange={(e) => setPolicyContent(e.target.value)}
                      placeholder="Write policy terms here..."
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  ) : (
                    <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 hover:border-blue-400 rounded-xl px-3 py-4 text-xs text-slate-500 cursor-pointer bg-slate-50/50">
                      <Upload className="w-4 h-4 text-blue-600" />
                      <span>{pdfFile ? pdfFile.name : 'Click to upload PDF file'}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnPublic}
                    onChange={(e) => setShowOnPublic(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Show on public website</span>
                </label>
              </>
            )}

            {activeTab === 'copyright' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Work Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Core AI Engine v2"
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Startup</label>
                    <select
                      value={startupId}
                      onChange={(e) => setStartupId(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                    >
                      <option value="">Select startup (optional)</option>
                      {startups.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Work Type</label>
                    <select
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                    >
                      {WORK_TYPES.map((wt) => (
                        <option key={wt} value={wt}>
                          {wt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Reg Number</label>
                    <input
                      type="text"
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      placeholder="e.g. L-10293/2026"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Filing Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="Not filed">Not filed</option>
                    <option value="Applied">Applied</option>
                    <option value="Registered">Registered</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Certificate Upload</label>
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 hover:border-blue-400 rounded-xl px-3 py-4 text-xs text-slate-500 cursor-pointer bg-slate-50/50">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>{pdfFile ? pdfFile.name : 'Click to upload certificate (PDF)'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,image/*"
                      className="hidden"
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </>
            )}

            {activeTab === 'trademark' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mark Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Arba360"
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Startup</label>
                    <select
                      value={startupId}
                      onChange={(e) => setStartupId(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                    >
                      <option value="">Select startup (optional)</option>
                      {startups.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                    <input
                      type="text"
                      value={tmClass}
                      onChange={(e) => setTmClass(e.target.value)}
                      placeholder="e.g. Class 42"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Application Number</label>
                    <input
                      type="text"
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      placeholder="e.g. TM-5928410"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Filing Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="Not filed">Not filed</option>
                    <option value="Applied">Applied</option>
                    <option value="Registered">Registered</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Logo Image</label>
                    <label className="flex items-center justify-center gap-1.5 w-full border border-dashed border-slate-300 hover:border-blue-400 rounded-xl px-2.5 py-3 text-[11px] text-slate-500 cursor-pointer bg-slate-50/50">
                      <ImageIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{logoFile ? logoFile.name : 'Upload logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Certificate Upload</label>
                    <label className="flex items-center justify-center gap-1.5 w-full border border-dashed border-slate-300 hover:border-blue-400 rounded-xl px-2.5 py-3 text-[11px] text-slate-500 cursor-pointer bg-slate-50/50">
                      <Upload className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{pdfFile ? pdfFile.name : 'Upload certificate'}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf,image/*"
                        className="hidden"
                        onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}

export default function IncubatorLegalPage() {
  return (
    <ProtectedRoute>
      <LegalPageContent />
    </ProtectedRoute>
  );
}
