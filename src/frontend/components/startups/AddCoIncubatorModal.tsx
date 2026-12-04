'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Building2, Search, Check, Loader2, Share2, Layers, Download, FileText } from 'lucide-react';
import { apiClient } from '@/services/apiClient';

interface OrganizationOption {
  id: string;
  name: string;
  logo_url?: string | null;
  slug?: string;
  city?: string;
  state?: string;
}

interface AddCoIncubatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd?: (created: any) => void;
  onSuccess?: () => void;
  startupName: string;
  startupId?: string;
  mode?: 'incubator' | 'startup';
  homeIncubatorId?: string | null;
  preselectedPartner?: {
    id?: string;
    co_incubator_id?: string;
    co_incubator?: { id: string; name: string };
    name?: string;
  } | null;
}

const SCOPE_OPTIONS = [
  { id: 'lab', label: 'Lab & equipment', desc: 'Hardware testing & lab facilities' },
  { id: 'mentors', label: 'Mentors', desc: 'Advisors, specialists & expert pool' },
  { id: 'funding', label: 'Funding', desc: 'Investor network & grants' },
  { id: 'profile', label: 'Profile', desc: 'Deck, pitch & team info' },
  { id: 'financials', label: 'Financials', desc: 'Revenue, burn & metrics' },
];

export const AddCoIncubatorModal: React.FC<AddCoIncubatorModalProps> = ({
  isOpen,
  onClose,
  onAdd,
  onSuccess,
  startupName,
  startupId,
  mode = 'incubator',
  homeIncubatorId,
  preselectedPartner,
}) => {
  const isStartupMode = mode === 'startup';
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(false);
  const [orgSearch, setOrgSearch] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['lab', 'mentors', 'profile']);
  const [message, setMessage] = useState('');
  const [mouFile, setMouFile] = useState<File | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [pocName, setPocName] = useState('');
  const [pocEmail, setPocEmail] = useState('');
  const [revenueSharePct, setRevenueSharePct] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  // Fetch active partner organizations from /api/v1/incubators
  useEffect(() => {
    if (!isOpen) return;

    let mounted = true;
    async function fetchOrgs() {
      try {
        setLoadingOrgs(true);
        setErrorMessage(null);
        const res = await fetch('/api/v1/incubators');
        if (res.ok) {
          const json = await res.json();
          const list: OrganizationOption[] = json.data || [];
          const excludeOrgId =
            homeIncubatorId ||
            (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null);
          // Filter out current/home organization
          const available = list.filter((o) => o.id !== excludeOrgId);
          if (mounted) {
            setOrganizations(available);

            // If preselected partner passed, choose it
            const targetPartnerId =
              preselectedPartner?.co_incubator_id ||
              preselectedPartner?.co_incubator?.id ||
              preselectedPartner?.id;
            if (targetPartnerId && available.some((o) => o.id === targetPartnerId)) {
              setSelectedOrgId(targetPartnerId);
            } else if (available.length > 0 && !selectedOrgId) {
              setSelectedOrgId(available[0].id);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load incubators:', err);
      } finally {
        if (mounted) setLoadingOrgs(false);
      }
    }

    fetchOrgs();
    return () => {
      mounted = false;
    };
  }, [isOpen, preselectedPartner]);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setMessage('');
      setMouFile(null);
      setStartDate('');
      setEndDate('');
      setPocName('');
      setPocEmail('');
      setRevenueSharePct('');
      if (preselectedPartner) {
        const targetPartnerId =
          preselectedPartner.co_incubator_id ||
          preselectedPartner.co_incubator?.id ||
          preselectedPartner.id;
        if (targetPartnerId) setSelectedOrgId(targetPartnerId);
      }
    }
  }, [isOpen, preselectedPartner]);

  // Filtered organizations
  const filteredOrgs = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.city && o.city.toLowerCase().includes(q)) ||
        (o.state && o.state.toLowerCase().includes(q))
    );
  }, [organizations, orgSearch]);

  const toggleScope = (scopeId: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    if (!selectedOrgId) nextFieldErrors.org = 'Please select a partner incubator.';
    if (selectedScopes.length === 0) nextFieldErrors.scopes = 'Please select at least one shared item.';
    if (!isStartupMode) {
      if (!mouFile) nextFieldErrors.mouFile = 'MOU document (PDF) is required.';
      if (!pocName.trim()) nextFieldErrors.pocName = 'Contact name is required.';
      if (!pocEmail.trim()) {
        nextFieldErrors.pocEmail = 'Contact email is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pocEmail.trim())) {
        nextFieldErrors.pocEmail = 'Enter a valid email address.';
      }
    }

    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      setErrorMessage(Object.values(nextFieldErrors)[0]);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setToast(null);

    try {
      const res = isStartupMode
        ? await apiClient.post(`/startups/${startupId}/co-incubations`, {
            co_incubator_id: selectedOrgId,
            shared_scope: selectedScopes,
            message: message.trim() || undefined,
          })
        : await apiClient.post('/co-incubations', {
            startup_id: startupId,
            co_incubator_id: selectedOrgId,
            shared_scope: selectedScopes,
            message: message.trim() || undefined,
          });

      const createdCollab = res.data?.data;
      if (!isStartupMode && (mouFile || startDate || endDate || pocName.trim() || pocEmail.trim())) {
        const fd = new FormData();
        fd.append('type', 'incubator');
        fd.append('title', `Co-incubation MOU${startupName ? `: ${startupName}` : ''}`);
        fd.append('party_b_id', selectedOrgId);
        if (startupId) fd.append('startup_id', startupId);
        if (createdCollab?.id) fd.append('collab_id', createdCollab.id);
        if (startDate) fd.append('start_date', startDate);
        if (endDate) fd.append('end_date', endDate);
        fd.append('status', 'pending');
        fd.append('is_signed', 'false');
        if (mouFile) fd.append('file', mouFile);
        await apiClient.post('/mous', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      setToast({ type: 'success', message: 'Co-incubation request sent!' });
      if (onAdd) onAdd(createdCollab);
      if (onSuccess) onSuccess();
      setTimeout(() => {
        setToast(null);
        onClose();
      }, 600);
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'An unexpected error occurred. Please try again.';
      setErrorMessage(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
<<<<<<< HEAD
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150 font-sans">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[130] px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium text-white ${
            toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {toast.message}
        </div>
      )}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[95vh] sm:max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Fixed Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-white">
=======
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
>>>>>>> backend/test
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">Add co-incubator</h3>
            <p className="text-xs text-slate-500 mt-0.5">Send a partnership invitation for {startupName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

<<<<<<< HEAD
        {/* Scrollable Form Body */}
        <form id="co-incubator-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {errorMessage && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {errorMessage}
            </div>
          )}

          {/* 1. Searchable Partner Incubator Select */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Partner incubator <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search organizations..."
                value={orgSearch}
                onChange={(e) => setOrgSearch(e.target.value)}
                className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900 mb-1.5"
              />
            </div>

            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
              {loadingOrgs ? (
                <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                  <span>Loading incubators...</span>
                </div>
              ) : filteredOrgs.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No matching partner incubators found.
                </div>
              ) : (
                filteredOrgs.map((org) => {
                  const isSelected = selectedOrgId === org.id;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => setSelectedOrgId(org.id)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white font-medium'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <div
                          className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                            isSelected ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {org.name.slice(0, 2).toUpperCase()}
                        </div>
                        <span className="truncate">{org.name}</span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 2. Choose What is Shared */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              What is shared
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SCOPE_OPTIONS.map((opt) => {
                const checked = selectedScopes.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleScope(opt.id)}
                    className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                      checked
                        ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">{opt.label}</span>
                      {checked && <Check className="w-3 h-3 text-white" />}
                    </div>
                    <p
                      className={`text-[10px] mt-0.5 line-clamp-1 ${
                        checked ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2b. MOU & Partnership Details (Incubator mode only) */}
          {!isStartupMode && (
          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                MOU upload <span className="text-red-500">*</span>{' '}
                <span className="text-slate-400 font-normal">(PDF, max 5MB)</span>
              </label>
=======
        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {errorMessage}
              </div>
            )}

            {/* 1. Searchable Partner Incubator Select */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Partner incubator
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search organizations..."
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900 mb-1.5"
                />
              </div>

              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                {loadingOrgs ? (
                  <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                    <span>Loading incubators...</span>
                  </div>
                ) : filteredOrgs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No matching partner incubators found.
                  </div>
                ) : (
                  filteredOrgs.map((org) => {
                    const isSelected = selectedOrgId === org.id;
                    return (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => setSelectedOrgId(org.id)}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white font-medium'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <div
                            className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              isSelected ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {org.name.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="truncate">{org.name}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 2. Choose What is Shared */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                What is shared
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SCOPE_OPTIONS.map((opt) => {
                  const checked = selectedScopes.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleScope(opt.id)}
                      className={`p-2 rounded-lg text-left border transition-all cursor-pointer ${
                        checked
                          ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">{opt.label}</span>
                        {checked && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <p
                        className={`text-[10px] mt-0.5 line-clamp-1 ${
                          checked ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Partnership Details */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Point of contact name</label>
                  <input
                    type="text"
                    value={pocName}
                    onChange={(e) => setPocName(e.target.value)}
                    placeholder="e.g. Ananya Rao"
                    className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Point of contact email</label>
                  <input
                    type="email"
                    value={pocEmail}
                    onChange={(e) => setPocEmail(e.target.value)}
                    placeholder="poc@incubator.org"
                    className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Revenue share % <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={revenueSharePct}
                  onChange={(e) => setRevenueSharePct(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            {/* 4. Optional Message */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Message <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Add details, objectives or special arrangements for the partner..."
                className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900 resize-none"
              />
            </div>

            {/* 5. Shifted Downward: Sample MOU Download + MOU Upload */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-medium text-slate-700">
                  MOU upload <span className="text-slate-400 font-normal">(PDF, max 5MB, optional)</span>
                </label>
                <a
                  href="/samples/mou.docx"
                  download="sample-mou.docx"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-[11px] font-semibold transition"
                  title="Download sample MOU Word document template"
                >
                  <Download className="w-3 h-3" />
                  <span>Sample MOU (.docx)</span>
                </a>
              </div>

>>>>>>> backend/test
              <input
                type="file"
                required
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f && f.size > 5 * 1024 * 1024) {
                    setErrorMessage('MOU PDF must be 5MB or smaller.');
                    e.target.value = '';
                    return;
                  }
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, mouFile: '' }));
                  setMouFile(f);
                }}
<<<<<<< HEAD
                className={`w-full text-xs border rounded-lg px-2.5 py-1.5 text-slate-700 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 ${
                  fieldErrors.mouFile ? 'border-red-300' : 'border-slate-200'
                }`}
              />
              {fieldErrors.mouFile && (
                <p className="text-[11px] text-red-600 mt-1">{fieldErrors.mouFile}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Point of contact name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={pocName}
                  onChange={(e) => {
                    setPocName(e.target.value);
                    if (fieldErrors.pocName) setFieldErrors((p) => ({ ...p, pocName: '' }));
                  }}
                  placeholder="e.g. Ananya Rao"
                  className={`w-full text-xs p-2 rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-1 ${
                    fieldErrors.pocName ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-slate-900'
                  }`}
                />
                {fieldErrors.pocName && <p className="text-[11px] text-rose-600 mt-0.5">{fieldErrors.pocName}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Point of contact email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={pocEmail}
                  onChange={(e) => {
                    setPocEmail(e.target.value);
                    if (fieldErrors.pocEmail) setFieldErrors((p) => ({ ...p, pocEmail: '' }));
                  }}
                  placeholder="poc@incubator.org"
                  className={`w-full text-xs p-2 rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-1 ${
                    fieldErrors.pocEmail ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-slate-900'
                  }`}
                />
                {fieldErrors.pocEmail && <p className="text-[11px] text-rose-600 mt-0.5">{fieldErrors.pocEmail}</p>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Revenue share % <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={revenueSharePct}
                onChange={(e) => setRevenueSharePct(e.target.value)}
                placeholder="e.g. 10"
                className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
=======
                className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 cursor-pointer"
              />

              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <FileText className="w-3 h-3 shrink-0" />
                <span>Need a template? Download the sample MOU (.docx), customize it, and upload as PDF.</span>
              </p>
>>>>>>> backend/test
            </div>
          </div>
          )}

<<<<<<< HEAD
          {/* 3. Optional Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Message <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Add details, objectives or special arrangements for the partner..."
              className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900 resize-none"
            />
=======
          {/* Sticky Footer */}
          <div className="px-5 py-3.5 flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedOrgId}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer inline-flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Send request</span>
            </button>
>>>>>>> backend/test
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="shrink-0 px-5 py-3 flex items-center justify-end gap-2 border-t border-slate-100 bg-white">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="co-incubator-form"
            disabled={submitting || !selectedOrgId}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer inline-flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitting ? 'Sending...' : 'Send request'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
