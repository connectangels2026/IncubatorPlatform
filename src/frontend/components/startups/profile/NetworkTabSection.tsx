'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from '@/backend/lib/supabase';
import {
  Users,
  Briefcase,
  Handshake,
  Plus,
  Trash2,
  ChevronDown,
  Building2,
  Calendar,
  ExternalLink,
  Award,
  FileCheck,
  Upload,
  Loader2,
} from 'lucide-react';
import { StartupItem, AllocatedMentor, AllocatedInvestor, CoIncubatorItem } from '../types';

interface NetworkTabSectionProps {
  startup: StartupItem;
  mentors: AllocatedMentor[];
  investors: AllocatedInvestor[];
  coIncubators: any[];
  isLoading?: boolean;
  onAllocateMentorClick?: (startup: StartupItem) => void;
  onRemoveMentor?: (startupId: string, mentorId: string) => void;
  onAllocateInvestorClick?: (startup: StartupItem) => void;
  onUpdateInvestorInterest?: (startupId: string, investorId: string, level: AllocatedInvestor['interestLevel']) => void;
  onRemoveInvestor?: (startupId: string, investorId: string) => void;
  onAddCoIncubatorClick?: (startup: StartupItem, prefillPartner?: any) => void;
  onSignMOUClick?: (startup: StartupItem, partner: any) => void;
  onRemoveCoIncubator?: (startupId: string, partnerId: string) => void;
  onEndCoIncubation?: (startupId: string, coincId: string) => void;
}

export function NetworkTabSection({
  startup,
  mentors = [],
  investors = [],
  coIncubators = [],
  isLoading = false,
  onAllocateMentorClick = () => {},
  onRemoveMentor = () => {},
  onAllocateInvestorClick = () => {},
  onUpdateInvestorInterest = () => {},
  onRemoveInvestor = () => {},
  onAddCoIncubatorClick = () => {},
  onSignMOUClick = () => {},
  onRemoveCoIncubator = () => {},
  onEndCoIncubation = () => {},
}: NetworkTabSectionProps) {
  const [filter, setFilter] = useState<'all' | 'mentors' | 'investors' | 'co-incubators'>('all');
  const [allocateDropdownOpen, setAllocateDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setAllocateDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [dealInvestors, setDealInvestors] = useState<any[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [cancellingDealId, setCancellingDealId] = useState<string | null>(null);
  const [uploadingDealId, setUploadingDealId] = useState<string | null>(null);
  const [dealToast, setDealToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showDealToast = (message: string, type: 'success' | 'error' = 'success') => {
    setDealToast({ message, type });
    setTimeout(() => setDealToast(null), 3500);
  };

  const loadStartupDeals = useCallback(async () => {
    if (!startup?.id) return;
    setLoadingDeals(true);
    try {
      const { data } = await supabase
        .from('deals')
        .select(
          'id, status, reject_reason, mou_url, investor_doc_url, term_sheet_url, agreement_url, created_at, investor_profiles(id, full_name, organization_name, investor_type, ticket_size_min, ticket_size_max)'
        )
        .eq('startup_id', startup.id)
        .order('created_at', { ascending: false });
      setDealInvestors(data || []);
    } finally {
      setLoadingDeals(false);
    }
  }, [startup?.id]);

  useEffect(() => {
    loadStartupDeals();
    if (!startup?.id) return;
    const channel = supabase
      .channel(`startup-deals-${startup.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deals', filter: `startup_id=eq.${startup.id}` },
        () => {
          loadStartupDeals();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [startup?.id, loadStartupDeals]);

  const handleCancelDeal = async (dealId: string) => {
    setCancellingDealId(dealId);
    try {
      const { error } = await supabase
        .from('deals')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', dealId);
      if (error) throw error;
      setDealInvestors((prev) =>
        prev.map((d) => (d.id === dealId ? { ...d, status: 'cancelled' } : d))
      );
      showDealToast('Introduction cancelled');
    } catch (err: any) {
      showDealToast(err?.message || 'Failed to cancel introduction', 'error');
    } finally {
      setCancellingDealId(null);
    }
  };

  const handleUploadTermSheet = async (dealId: string, file: File) => {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showDealToast('PDF files only', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showDealToast('File must be 10 MB or less', 'error');
      return;
    }
    setUploadingDealId(dealId);
    try {
      const path = `${dealId}/term-sheet.pdf`;
      const { error: upErr } = await supabase.storage
        .from('deal-docs')
        .upload(path, file, { upsert: true, contentType: 'application/pdf' });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase
        .from('deals')
        .update({ term_sheet_url: path, updated_at: new Date().toISOString() })
        .eq('id', dealId);
      if (dbErr) throw dbErr;

      setDealInvestors((prev) =>
        prev.map((d) => (d.id === dealId ? { ...d, term_sheet_url: path } : d))
      );
      showDealToast('Term sheet uploaded');
    } catch (err: any) {
      showDealToast(err?.message || 'Failed to upload term sheet', 'error');
    } finally {
      setUploadingDealId(null);
    }
  };

  const handleViewDealDoc = async (path: string) => {
    const { data, error } = await supabase.storage
      .from('deal-docs')
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      showDealToast(error?.message || 'Unable to open document', 'error');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noreferrer');
  };

  const DEAL_STATUS_META: Record<string, { label: string; cls: string }> = {
    invited: { label: 'Pending', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    viewing: { label: 'Viewing', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    accepted: { label: 'Accepted', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    in_talks: { label: 'In Talks', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    term_sheet: { label: 'Term Sheet', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
    closed: { label: 'Pending Confirm', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    closed_confirmed: { label: 'Closed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    dropped: { label: 'Dropped', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    expired: { label: 'Expired', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
  };

  const totalCount = mentors.length + dealInvestors.length + coIncubators.length;

  return (
    <div className="space-y-6">
      {/* Network Header & Segmented Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        {/* Segmented Filter */}
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'hover:text-slate-900'
            }`}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('mentors')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filter === 'mentors'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'hover:text-slate-900'
            }`}
          >
            Mentors ({mentors.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('investors')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filter === 'investors'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'hover:text-slate-900'
            }`}
          >
            Investors ({dealInvestors.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('co-incubators')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              filter === 'co-incubators'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'hover:text-slate-900'
            }`}
          >
            Co-incubators ({coIncubators.length})
          </button>
        </div>

        {/* Unified "+ Allocate" Dropdown Menu */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setAllocateDropdownOpen(!allocateDropdownOpen)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Allocate</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-80" />
          </button>

          {allocateDropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-30 animate-in fade-in zoom-in-95 duration-100">
              <button
                type="button"
                onClick={() => {
                  setAllocateDropdownOpen(false);
                  onAllocateMentorClick(startup);
                }}
                className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-indigo-600" />
                Allocate mentor
              </button>
              <button
                type="button"
                onClick={() => {
                  setAllocateDropdownOpen(false);
                  onAllocateInvestorClick(startup);
                }}
                className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                Allocate investor
              </button>
              <button
                type="button"
                onClick={() => {
                  setAllocateDropdownOpen(false);
                  onAddCoIncubatorClick(startup);
                }}
                className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Handshake className="w-3.5 h-3.5 text-indigo-600" />
                Add co-incubator
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 1. Mentors Section */}
      {(filter === 'all' || filter === 'mentors') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              Allocated mentors ({mentors.length})
            </h4>
            {mentors.length > 0 && filter === 'all' && (
              <button
                type="button"
                onClick={() => onAllocateMentorClick(startup)}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-medium"
              >
                + Add mentor
              </button>
            )}
          </div>

          {mentors.length === 0 ? (
            <div className="py-4 px-4 bg-slate-50/60 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
              <span>No mentors allocated yet.</span>
              <button
                type="button"
                onClick={() => onAllocateMentorClick(startup)}
                className="text-indigo-600 font-medium hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                Allocate mentor
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white">
              {mentors.map((mentor) => {
                const statusLower = (mentor.status || 'active').toLowerCase();
                const chipClass =
                  statusLower === 'pending'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : statusLower === 'declined'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : statusLower === 'ended'
                    ? 'bg-slate-100 text-slate-600 border border-slate-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                const statusLabel =
                  statusLower === 'pending'
                    ? 'Pending'
                    : statusLower === 'declined'
                    ? 'Declined'
                    : statusLower === 'ended'
                    ? 'Ended'
                    : 'Active';
                return (
                  <div key={mentor.id} className="p-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-xs shrink-0">
                        {mentor.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{mentor.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {mentor.domain} • <span className="text-slate-600">{mentor.type}</span>
                        </p>
                        {statusLower === 'declined' && mentor.decline_reason && (
                          <p className="text-[11px] text-rose-600 mt-1">
                            Declined reason: {mentor.decline_reason}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${chipClass}`}>
                        {statusLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveMentor(startup.id, mentor.id)}
                        className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Remove mentor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. Investors Section */}
      {(filter === 'all' || filter === 'investors') && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
              Connected investors ({dealInvestors.length})
            </h4>
            {dealInvestors.length > 0 && filter === 'all' && (
              <button
                type="button"
                onClick={() => onAllocateInvestorClick?.(startup)}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-medium cursor-pointer"
              >
                + Add investor
              </button>
            )}
          </div>

          {loadingDeals && dealInvestors.length === 0 ? (
            <div className="py-4 px-4 bg-slate-50/60 rounded-xl border border-slate-200/80 text-xs text-slate-400">
              Loading connected investors...
            </div>
          ) : dealInvestors.length === 0 ? (
            <div className="py-4 px-4 bg-slate-50/60 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
              <span>No investors connected yet.</span>
              <button
                type="button"
                onClick={() => onAllocateInvestorClick?.(startup)}
                className="text-indigo-600 font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Introduce investor
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white">
              {dealInvestors.map((deal) => {
                const inv = deal.investor_profiles || {};
                const invName = inv.full_name || inv.organization_name || 'Investor';
                const ticketLabel =
                  inv.ticket_size_min || inv.ticket_size_max
                    ? `$${Number(inv.ticket_size_min || 0).toLocaleString()}–$${Number(
                        inv.ticket_size_max || 0
                      ).toLocaleString()}`
                    : '';
                const meta = DEAL_STATUS_META[deal.status] || {
                  label: deal.status,
                  cls: 'bg-slate-100 text-slate-600 border-slate-200',
                };
                const canCancel = deal.status === 'invited' || deal.status === 'viewing';

                return (
                  <div
                    key={deal.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center text-xs shrink-0">
                        {invName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{invName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {inv.organization_name || inv.investor_type || 'Investor'}
                          {ticketLabel ? ` • ${ticketLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      <span
                        title={
                          deal.status === 'rejected' && deal.reject_reason
                            ? `Reason: ${deal.reject_reason}`
                            : undefined
                        }
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      {(deal.status === 'in_talks' || deal.status === 'term_sheet') && (
                        <label className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                          {uploadingDealId === deal.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3 text-slate-500" />
                          )}
                          <span>{deal.term_sheet_url ? 'Replace term sheet' : 'Upload term sheet'}</span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf"
                            className="hidden"
                            disabled={uploadingDealId === deal.id}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadTermSheet(deal.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                      {deal.mou_url && (
                        <button
                          type="button"
                          onClick={() => handleViewDealDoc(deal.mou_url)}
                          className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View MOU</span>
                        </button>
                      )}
                      {deal.investor_doc_url && (
                        <button
                          type="button"
                          onClick={() => handleViewDealDoc(deal.investor_doc_url)}
                          className="px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Investor Signed Doc</span>
                        </button>
                      )}
                      {deal.term_sheet_url && (
                        <button
                          type="button"
                          onClick={() => handleViewDealDoc(deal.term_sheet_url)}
                          className="px-2 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View term sheet</span>
                        </button>
                      )}
                      {deal.agreement_url && (
                        <button
                          type="button"
                          onClick={() => handleViewDealDoc(deal.agreement_url)}
                          className="px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View agreement</span>
                        </button>
                      )}
                      {deal.status === 'closed' && (
                        <button
                          type="button"
                          disabled={cancellingDealId === deal.id}
                          onClick={async () => {
                            setCancellingDealId(deal.id);
                            try {
                              const { error } = await supabase
                                .from('deals')
                                .update({ status: 'closed_confirmed', updated_at: new Date().toISOString() })
                                .eq('id', deal.id);
                              if (error) throw error;
                              setDealInvestors((prev) =>
                                prev.map((d) =>
                                  d.id === deal.id ? { ...d, status: 'closed_confirmed' } : d
                                )
                              );
                              showDealToast('Deal close confirmed');
                            } catch (err: any) {
                              showDealToast(err?.message || 'Failed to confirm close', 'error');
                            } finally {
                              setCancellingDealId(null);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Confirm Close
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingDealId === deal.id}
                          onClick={() => handleCancelDeal(deal.id)}
                          className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. Co-Incubations Section */}
      {(filter === 'all' || filter === 'co-incubators') && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
              <Handshake className="w-3.5 h-3.5 text-slate-700" />
              Co-incubators ({coIncubators.length})
            </h4>
            {coIncubators.length > 0 && filter === 'all' && (
              <button
                type="button"
                onClick={() => onAddCoIncubatorClick(startup)}
                className="text-xs text-slate-900 hover:text-slate-700 font-medium cursor-pointer"
              >
                + Add co-incubator
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white animate-pulse">
              {[1, 2].map((i) => (
                <div key={i} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-200" />
                    <div className="space-y-1.5">
                      <div className="w-32 h-3.5 bg-slate-200 rounded" />
                      <div className="w-20 h-2.5 bg-slate-100 rounded" />
                    </div>
                  </div>
                  <div className="w-16 h-5 bg-slate-100 rounded-full" />
                </div>
              ))}
            </div>
          ) : coIncubators.length === 0 ? (
            <div className="py-6 px-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 text-center space-y-2">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto shadow-2xs">
                <Building2 className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-800">No co-incubators connected</p>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                Partner with another incubator to share facilities, mentor networks, and cohort resources.
              </p>
              <button
                type="button"
                onClick={() => onAddCoIncubatorClick(startup)}
                className="mt-1 px-3 py-1.5 bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3 h-3" />
                <span>Add co-incubator</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white">
              {coIncubators.map((co) => {
                const partnerName =
                  co.co_incubator?.name || co.name || co.partner_name || 'Partner Incubator';
                const partnerLogo = co.co_incubator?.logo_url;
                const status = (co.status || 'pending').toLowerCase();
                const isPending = status === 'pending';
                const isActive = status === 'active';
                const isDeclined = status === 'rejected' || status === 'declined';
                const isEnded = status === 'ended' || status === 'terminated' || status === 'completed';
                const rejectReason = co.reject_reason || co.rejectReason;
                const sharedScope: string[] = Array.isArray(co.shared_scope)
                  ? co.shared_scope
                  : Array.isArray(co.sharedScope)
                  ? co.sharedScope
                  : [];

                return (
                  <div
                    key={co.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden border border-slate-200/80">
                        {partnerLogo ? (
                          <img
                            src={partnerLogo}
                            alt={partnerName}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Building2 className="w-4 h-4 text-slate-600" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-slate-900 truncate">{partnerName}</p>
                          {co.mou_signed && (
                            <span className="text-[10px] text-emerald-600 font-medium flex items-center gap-0.5">
                              • MOU signed
                            </span>
                          )}
                        </div>

                        {/* Shared Scopes */}
                        {sharedScope.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {sharedScope.map((s) => (
                              <span
                                key={s}
                                className="px-1.5 py-0.2 rounded text-[10px] font-normal bg-slate-100 text-slate-600 capitalize"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Reject Reason on Declined */}
                        {isDeclined && rejectReason && (
                          <p className="text-[11px] text-rose-600 mt-1 font-normal italic">
                            Reason: &ldquo;{rejectReason}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Status Chip & Actions */}
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      {/* Status Chip */}
                      {isPending && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          Pending
                        </span>
                      )}
                      {isActive && (
                        <>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Active
                          </span>
                          {onEndCoIncubation && (
                            <button
                              type="button"
                              onClick={() => onEndCoIncubation(startup.id, co.id)}
                              className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                              title="End co-incubation"
                            >
                              End
                            </button>
                          )}
                        </>
                      )}
                      {isDeclined && (
                        <>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                            Declined
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddCoIncubatorClick(startup, co)}
                            className="px-2 py-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
                          >
                            Request again
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCoIncubator(startup.id, co.id)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            title="Remove from list"
                          >
                            Remove
                          </button>
                        </>
                      )}
                      {isEnded && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Ended
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {dealToast && (
        <div
          className={`fixed bottom-5 right-5 z-[130] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white ${
            dealToast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {dealToast.message}
        </div>
      )}
    </div>
  );
}

