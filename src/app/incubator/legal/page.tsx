'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  makeIncubatorCacheKey,
  readIncubatorCache,
  useIncubatorCachedFetch,
  useIncubatorHydrated,
} from '@/frontend/lib/incubatorCache';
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
  Lock,
  DollarSign,
  TrendingUp,
  UserCheck,
  Heart,
  GraduationCap,
  Users,
  Check,
  Edit3,
} from 'lucide-react';
import { POLICY_TEMPLATES, fillPolicyPlaceholders, PolicyTemplate } from './policyTemplates';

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
  acceptance_count?: number;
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
  copyright: ['all', 'Not filed', 'Applied', 'Registered', 'Fee pending'],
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
  if (s === 'applied') {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  // Draft / Not filed
  return 'bg-slate-100 text-slate-700 border-slate-200';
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

function parseCopyrightMeta(partyName?: string | null): {
  workType: string;
  feeAmount: number;
  feeStatus: 'Pending' | 'Paid';
  receiptUrl: string | null;
} {
  if (!partyName) return { workType: 'Other', feeAmount: 500, feeStatus: 'Pending', receiptUrl: null };
  try {
    const parsed = JSON.parse(partyName);
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        workType: parsed.workType || 'Other',
        feeAmount: Number(parsed.feeAmount ?? 500) || 500,
        feeStatus: parsed.feeStatus === 'Paid' ? 'Paid' : 'Pending',
        receiptUrl: parsed.receiptUrl || null,
      };
    }
  } catch {
    // Plain workType string fallback
  }
  return { workType: partyName, feeAmount: 500, feeStatus: 'Pending', receiptUrl: null };
}

function parsePolicyMeta(partyName?: string | null): { category: string; content: string } {
  if (!partyName) return { category: 'Policy', content: '' };
  try {
    const parsed = JSON.parse(partyName);
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        category: parsed.category || 'Policy',
        content: parsed.content || '',
      };
    }
  } catch {
    // Plain text fallback
  }
  return { category: partyName, content: '' };
}

function getTemplateIcon(iconName: PolicyTemplate['iconName']) {
  switch (iconName) {
    case 'shield': return ShieldCheck;
    case 'file': return FileText;
    case 'users': return Users;
    case 'lock': return Lock;
    case 'award': return Award;
    case 'dollar': return DollarSign;
    case 'trending': return TrendingUp;
    case 'userCheck': return UserCheck;
    case 'heart': return Heart;
    case 'graduation': return GraduationCap;
    default: return FileText;
  }
}

function LegalPageContent() {
  const { organization, user } = useAuth();
  const getOrgId = () =>
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null) ||
    '';

  const [activeTab, setActiveTab] = useState<LegalTab>('mou');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const cacheUserId = user?.id;
  const cacheOrgId = getOrgId();
  const docsVariant = `${activeTab || 'mou'}_${statusFilter || 'all'}_${(searchQuery || '').trim()}`;
  const hydrated = useIncubatorHydrated();
  const cachedDocs =
    hydrated && cacheUserId && cacheOrgId
      ? readIncubatorCache<LegalDocument[]>(
          makeIncubatorCacheKey(cacheUserId, cacheOrgId, 'legal', docsVariant)
        )
      : null;
  const cachedStartups =
    hydrated && cacheUserId && cacheOrgId
      ? readIncubatorCache<StartupOption[]>(
          makeIncubatorCacheKey(cacheUserId, cacheOrgId, 'legal-startups')
        )
      : null;

  const [docs, setDocs] = useState<LegalDocument[]>(cachedDocs?.data || []);
  const [startups, setStartups] = useState<StartupOption[]>(cachedStartups?.data || []);
  const [loading, setLoading] = useState(!cachedDocs);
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
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [policyCategory, setPolicyCategory] = useState<string>('Custom');
  const [policyVersion, setPolicyVersion] = useState('v1.0');
  const [policyContent, setPolicyContent] = useState('');

  // Copyright / Trademark fields
  const [workType, setWorkType] = useState<string>(WORK_TYPES[0]);
  const [feeAmount, setFeeAmount] = useState<string>('500');
  const [feeStatus, setFeeStatus] = useState<'Pending' | 'Paid'>('Pending');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [tmClass, setTmClass] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const startupMap = useMemo(() => {
    const m = new Map<string, string>();
    startups.forEach((s) => m.set(s.id, s.name));
    return m;
  }, [startups]);

  const startupsSync = useIncubatorCachedFetch<StartupOption[]>({
    userId: cacheUserId,
    orgId: cacheOrgId,
    resource: 'legal-startups',
    enabled: Boolean(cacheOrgId),
    fetcher: async () => {
      const res = await apiClient.get('/startups', {
        headers: { 'x-org-id': cacheOrgId },
        params: { org_id: cacheOrgId, page: 1, limit: 200 },
      });
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      return list.map((s: any) => ({
        id: s.id,
        name: s.startup_name || s.name || 'Startup',
      }));
    },
    onData: (rows) => setStartups(rows),
  });

  const docsSync = useIncubatorCachedFetch<LegalDocument[]>({
    userId: cacheUserId,
    orgId: cacheOrgId,
    resource: 'legal',
    variant: docsVariant,
    enabled: Boolean(cacheOrgId),
    fetcher: async () => {
      const isFeePendingFilter = activeTab === 'copyright' && statusFilter === 'Fee pending';
      const res = await apiClient.get('/incubator/legal', {
        headers: { 'x-org-id': cacheOrgId },
        params: {
          org_id: cacheOrgId,
          type: activeTab,
          status: statusFilter !== 'all' && !isFeePendingFilter ? statusFilter : undefined,
          search: searchQuery.trim() || undefined,
        },
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      return isFeePendingFilter
        ? rows.filter((d: LegalDocument) => parseCopyrightMeta(d.party_name).feeStatus === 'Pending')
        : rows;
    },
    onData: (rows) => {
      setDocs(rows);
      setLoading(false);
    },
  });

  const fetchStartupsList = useCallback(() => startupsSync.refresh(), [startupsSync.refresh]);
  const fetchDocs = useCallback(() => docsSync.refresh(), [docsSync.refresh]);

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
    setEditingPolicyId(null);
    setPolicyCategory('Custom');
    setPolicyVersion('v1.0');
    setPolicyContent('');
    setWorkType(WORK_TYPES[0]);
    setFeeAmount('500');
    setFeeStatus('Pending');
    setReceiptFile(null);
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
    return res.data?.file_path || res.data?.file_url || null;
  };

  const openPolicyFromTemplate = (tpl?: PolicyTemplate) => {
    resetForm('policy');
    const incubatorName =
      organization?.name ||
      (typeof window !== 'undefined' ? localStorage.getItem('org_name') : null) ||
      'Our Incubator';
    const email = user?.email || 'legal@arba360.com';
    const date = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    if (tpl) {
      setTitle(tpl.title);
      setPolicyCategory(tpl.category);
      setPolicyVersion('v1.0');
      setPolicyContent(fillPolicyPlaceholders(tpl.body, { incubatorName, email, date }));
    } else {
      setTitle('');
      setPolicyCategory('Custom');
      setPolicyVersion('v1.0');
      setPolicyContent('');
    }
    setIsAddOpen(true);
  };

  const openEditPolicy = (doc: LegalDocument) => {
    resetForm('policy');
    const meta = parsePolicyMeta(doc.party_name);
    setEditingPolicyId(doc.id);
    setTitle(doc.title);
    setPolicyCategory(meta.category);
    setPolicyVersion(doc.reg_number || 'v1.0');
    setPolicyContent(meta.content);
    setIsAddOpen(true);
  };

  const handleSavePolicy = async (targetStatus: 'Draft' | 'Published') => {
    const orgId = getOrgId();
    if (!orgId) {
      setFormError('Organization ID not found');
      return;
    }
    if (!title.trim()) {
      setFormError('Policy title is required');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      const partyPayload = JSON.stringify({
        category: policyCategory || 'Custom',
        content: policyContent,
      });

      if (editingPolicyId) {
        await apiClient.patch(
          '/incubator/legal',
          {
            id: editingPolicyId,
            title: title.trim(),
            party_name: partyPayload,
            reg_number: policyVersion.trim() || 'v1.0',
            status: targetStatus,
          },
          { headers: { 'x-org-id': orgId } }
        );
      } else {
        const fd = new FormData();
        fd.append('type', 'policy');
        fd.append('title', title.trim());
        fd.append('party_name', partyPayload);
        fd.append('reg_number', policyVersion.trim() || 'v1.0');
        fd.append('status', targetStatus);
        fd.append('start_date', new Date().toISOString().split('T')[0]);
        await apiClient.post('/incubator/legal', fd, {
          headers: {
            'x-org-id': orgId,
            'Content-Type': 'multipart/form-data',
          },
        });
      }

      resetForm('policy');
      setIsAddOpen(false);
      fetchDocs();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save policy');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPolicyPdf = async (doc: LegalDocument) => {
    if (doc.file_url && !doc.file_url.endsWith('.txt')) {
      window.open(doc.file_url, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const { jsPDF } = await import('jspdf');
      const meta = parsePolicyMeta(doc.party_name);
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 48;
      let y = 52;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.setTextColor(15, 23, 42);
      pdf.text(doc.title, margin, y);
      y += 20;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(100, 116, 139);
      const incubatorName = organization?.name || 'Incubator';
      pdf.text(
        `${incubatorName}  •  ${doc.reg_number || 'v1.0'}  •  ${doc.status}  •  Updated ${formatDate(doc.start_date || doc.created_at)}`,
        margin,
        y
      );
      y += 14;

      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 22;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10.5);
      pdf.setTextColor(30, 41, 59);
      const text = meta.content || 'No content provided.';
      const lines = pdf.splitTextToSize(text, pageWidth - margin * 2);
      const pageHeight = pdf.internal.pageSize.getHeight();
      lines.forEach((line: string) => {
        if (y > pageHeight - 50) {
          pdf.addPage();
          y = 52;
        }
        pdf.text(line, margin, y);
        y += 15;
      });

      pdf.save(`${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${doc.reg_number || 'v1.0'}.pdf`);
    } catch (err) {
      console.error('Failed to export policy PDF:', err);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'policy') {
      await handleSavePolicy('Draft');
      return;
    }
    const orgId = getOrgId();
    if (!orgId) {
      setFormError('Organization ID not found');
      return;
    }

    const effectiveTitle = title.trim();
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
      } else if (activeTab === 'copyright') {
        let receiptUrl: string | null = null;
        if (receiptFile) {
          receiptUrl = await uploadSingleFile(orgId, receiptFile);
        }
        fd.append(
          'party_name',
          JSON.stringify({
            workType,
            feeAmount: Number(feeAmount) || 500,
            feeStatus,
            receiptUrl,
          })
        );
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
        ? 'Custom policy'
        : activeTab === 'copyright'
          ? 'Add Copyright'
          : 'Add Trademark';

  return (
    <DashboardLayout breadcrumbs={[{ label: 'Legal' }]}>
      <div className="space-y-6 w-full font-sans">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Legal</h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage MOUs, incubator policies, and intellectual property records.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeTab === 'policy') {
                openPolicyFromTemplate();
              } else {
                resetForm(activeTab);
                setIsAddOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#312e81] hover:bg-[#1e1b4b] text-white rounded-lg shadow-xs hover:shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{addButtonLabel}</span>
          </button>
        </div>

        {/* Controls: Tabs & Search Bar (matching Co-incubations) */}
        <div className="bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row gap-3 justify-between items-center">
          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${TABS.find((t) => t.id === activeTab)?.label.toLowerCase()}...`}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {STATUS_FILTERS[activeTab].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>

        {/* Content List / Cards / Empty State */}
        {activeTab === 'policy' ? (
          <div className="space-y-8">
            {/* Template Library */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Template library</h2>
                  <p className="text-xs text-slate-500">
                    Start from a pre-written incubator policy template with your details auto-filled.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {POLICY_TEMPLATES.map((tpl) => {
                  const Icon = getTemplateIcon(tpl.iconName);
                  const isAdded = docs.some(
                    (d) => d.title.trim().toLowerCase() === tpl.title.trim().toLowerCase()
                  );
                  return (
                    <div
                      key={tpl.id}
                      className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 flex flex-col justify-between gap-4 hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            {tpl.category}
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">{tpl.title}</h3>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-1">{tpl.description}</p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                        {isAdded ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3.5 h-3.5" />
                            <span>Added</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPolicyFromTemplate(tpl)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer"
                          >
                            <span>Use template</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Your Policies List */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Your policies</h2>
              {loading ? (
                <div className="bg-white rounded-xl border border-slate-200/90 p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                  <span>Loading policies...</span>
                </div>
              ) : docs.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <p className="text-xs text-slate-500">
                    No policies saved yet. Pick a template above or click Custom policy to create one.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-4">Title</th>
                          <th className="py-3 px-4">Version</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Accepted</th>
                          <th className="py-3 px-4">Last Updated</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {docs.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{doc.title}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                              {doc.reg_number || 'v1.0'}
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
                            <td className="py-3.5 px-4 text-slate-600 font-medium">
                              {doc.acceptance_count || 0} accepted
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {formatDate(doc.start_date || doc.created_at)}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditPolicy(doc)}
                                  title="Edit"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPolicyPdf(doc)}
                                  title="Download PDF"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : loading ? (
          <div className="bg-white rounded-xl border border-slate-200/90 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
            <span>Loading records...</span>
          </div>
        ) : docs.length === 0 ? (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
              {(() => {
                const Icon = TABS.find((t) => t.id === activeTab)?.icon || FileText;
                return <Icon className="w-6 h-6" />;
              })()}
            </div>
            <h3 className="text-sm font-semibold text-slate-800">
              No {TABS.find((t) => t.id === activeTab)?.label.toLowerCase()} found
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {searchQuery || statusFilter !== 'all'
                ? 'Try adjusting your search or status filter.'
                : `Get started by adding your first ${activeTab === 'mou' ? 'MOU' : activeTab}.`}
            </p>
          </div>
        ) : (
          /* MOUs / Copyright / Trademark Unified Table */
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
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
                        <th className="py-3 px-4">Fee</th>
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
                    const cpMeta = activeTab === 'copyright' ? parseCopyrightMeta(doc.party_name) : null;
                    const linkedStartupName = doc.startup_id ? startupMap.get(doc.startup_id) || 'Startup' : 'Incubator';

                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/70 transition-colors">
                        {activeTab === 'mou' && (
                          <>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#312e81] flex items-center justify-center shrink-0">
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

                        {activeTab === 'copyright' && cpMeta && (
                          <>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{doc.title}</td>
                            <td className="py-3.5 px-4 text-slate-600">{linkedStartupName}</td>
                            <td className="py-3.5 px-4 text-slate-600">{cpMeta.workType}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                              {doc.reg_number || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">{formatDate(doc.start_date)}</td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-700 font-medium">₹{cpMeta.feeAmount}</span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    cpMeta.feeStatus === 'Paid'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {cpMeta.feeStatus}
                                </span>
                                {cpMeta.receiptUrl && (
                                  <a
                                    href={cpMeta.receiptUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="View Payment Receipt"
                                    className="text-[#312e81] hover:text-[#1e1b4b] text-[10px] underline"
                                  >
                                    Receipt
                                  </a>
                                )}
                              </div>
                            </td>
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
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#312e81] hover:bg-indigo-50 transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </a>
                                <a
                                  href={doc.file_url}
                                  download
                                  title="Download"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#312e81] hover:bg-indigo-50 transition-colors"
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
          title={activeTab === 'policy' ? (editingPolicyId ? 'Edit Policy' : 'Policy Editor') : addButtonLabel}
          maxWidth={activeTab === 'policy' ? 'lg' : 'md'}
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
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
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
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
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
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-3 py-4 text-xs text-slate-500 cursor-pointer bg-slate-50/50">
                    <Upload className="w-4 h-4 text-[#312e81]" />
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
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Policy Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Privacy Policy"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Version</label>
                    <input
                      type="text"
                      value={policyVersion}
                      onChange={(e) => setPolicyVersion(e.target.value)}
                      placeholder="e.g. v1.0"
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Policy Text</label>
                  <textarea
                    rows={12}
                    value={policyContent}
                    onChange={(e) => setPolicyContent(e.target.value)}
                    placeholder="Write policy terms here..."
                    className="w-full text-xs leading-relaxed border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-sans focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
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
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Fee Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Fee Status</label>
                    <select
                      value={feeStatus}
                      onChange={(e) => setFeeStatus(e.target.value === 'Paid' ? 'Paid' : 'Pending')}
                      className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-900"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Paid">Paid</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Receipt <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                    className="w-full text-xs border border-slate-300 rounded-xl px-3 py-1.5 text-slate-700 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700"
                  />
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
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-3 py-4 text-xs text-slate-500 cursor-pointer bg-slate-50/50">
                    <Upload className="w-4 h-4 text-[#312e81]" />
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
                    <label className="flex items-center justify-center gap-1.5 w-full border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-2.5 py-3 text-[11px] text-slate-500 cursor-pointer bg-slate-50/50">
                      <ImageIcon className="w-3.5 h-3.5 text-[#312e81] shrink-0" />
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
                    <label className="flex items-center justify-center gap-1.5 w-full border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-2.5 py-3 text-[11px] text-slate-500 cursor-pointer bg-slate-50/50">
                      <Upload className="w-3.5 h-3.5 text-[#312e81] shrink-0" />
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
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              {activeTab === 'policy' ? (
                <>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSavePolicy('Draft')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer disabled:opacity-60"
                  >
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSavePolicy('Published')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#312e81] hover:bg-[#1e1b4b] text-white shadow-xs transition cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'Publishing...' : 'Publish'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#312e81] hover:bg-[#1e1b4b] text-white shadow-xs transition cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'Saving...' : 'Save'}</span>
                </button>
              )}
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
