'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

interface DealRow {
  id: string;
  investor_id: string;
  startup_id: string;
  incubator_id: string;
  status: string;
  message: string | null;
  shared_sections: string[];
  nda_required: boolean;
  nda_doc_url: string | null;
  signed_doc_url: string | null;
  reject_reason: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  created_at: string;
  startups: Record<string, any> | null;
  organizations?: { name?: string | null } | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  invited: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewing: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  in_talks: { label: 'In Talks', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  term_sheet: { label: 'Term Sheet', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  closed: { label: 'Closed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  expired: { label: 'Expired', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export default function DealInvitesPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [activeDeal, setActiveDeal] = useState<DealRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingSigned, setUploadingSigned] = useState(false);
  const [rejectModalDeal, setRejectModalDeal] = useState<DealRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadDeals = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('deals')
        .select('*, startups(*), organizations(name)')
        .eq('investor_id', id)
        .in('status', ['invited', 'viewing', 'in_talks', 'term_sheet', 'closed', 'rejected', 'expired'])
        .order('created_at', { ascending: false });

      if (error) {
        showToast(error.message, 'error');
        return;
      }

      const rows = (data || []) as DealRow[];
      const now = Date.now();
      const expiredIds = rows
        .filter(
          (d) =>
            d.status === 'invited' && now - new Date(d.created_at).getTime() > SEVEN_DAYS_MS
        )
        .map((d) => d.id);

      if (expiredIds.length > 0) {
        await supabase
          .from('deals')
          .update({ status: 'expired', updated_at: new Date().toISOString() })
          .in('id', expiredIds);
      }

      setDeals(
        rows.map((d) => (expiredIds.includes(d.id) ? { ...d, status: 'expired' } : d))
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDeals();
  }, [loadDeals]);

  const openDrawer = async (deal: DealRow) => {
    setActiveDeal(deal);
    if (deal.status === 'invited' && !deal.viewed_at) {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({ viewed_at: nowIso, updated_at: nowIso })
        .eq('id', deal.id);
      if (!error) {
        const updated = { ...deal, viewed_at: nowIso };
        setActiveDeal(updated);
        setDeals((prev) => prev.map((d) => (d.id === deal.id ? updated : d)));
      }
    }
  };

  const handleDownloadNda = async (deal: DealRow) => {
    if (!deal.nda_doc_url) return;
    const { data, error } = await supabase.storage
      .from('deal-docs')
      .createSignedUrl(deal.nda_doc_url, 3600);
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Could not download NDA', 'error');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noreferrer');
  };

  const handleUploadSignedNda = async (deal: DealRow, file: File) => {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('PDF files only', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('File must be 10 MB or less', 'error');
      return;
    }
    setUploadingSigned(true);
    try {
      const path = `${deal.id}/signed.pdf`;
      const { error: upErr } = await supabase.storage
        .from('deal-docs')
        .upload(path, file, { upsert: true, contentType: 'application/pdf' });
      if (upErr) throw upErr;

      const nowIso = new Date().toISOString();
      const { error: dbErr } = await supabase
        .from('deals')
        .update({ signed_doc_url: path, updated_at: nowIso })
        .eq('id', deal.id);
      if (dbErr) throw dbErr;

      const updated = { ...deal, signed_doc_url: path };
      setDeals((prev) => prev.map((d) => (d.id === deal.id ? updated : d)));
      setActiveDeal(updated);
      showToast('Signed NDA saved — startup profile unlocked');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload signed NDA', 'error');
    } finally {
      setUploadingSigned(false);
    }
  };

  const handleAcceptDeal = async (deal: DealRow) => {
    if (deal.nda_required && !deal.signed_doc_url) {
      showToast('Please upload the signed NDA PDF first', 'error');
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({
          status: 'in_talks',
          accepted_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', deal.id);
      if (error) throw error;

      showToast('Invite accepted — moved to In Talks');
      setActiveDeal(null);
      await loadDeals();
    } catch (err: any) {
      showToast(err?.message || 'Failed to accept deal', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalDeal || !rejectReason.trim()) return;
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({
          status: 'rejected',
          reject_reason: rejectReason.trim(),
          updated_at: nowIso,
        })
        .eq('id', rejectModalDeal.id);
      if (error) throw error;

      showToast('Invite rejected');
      setRejectModalDeal(null);
      setRejectReason('');
      setActiveDeal(null);
      await loadDeals();
    } catch (err: any) {
      showToast(err?.message || 'Failed to reject invite', 'error');
    } finally {
      setBusy(false);
    }
  };

  const hasSection = (deal: DealRow, name: string) =>
    (deal.shared_sections || []).some((s) => s.toLowerCase() === name.toLowerCase());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Deal Invites</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Review startup introductions from incubators and accept or reject invites.
        </p>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : deals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
          No deal invites yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {deals.map((deal) => {
            const st = deal.startups || {};
            const badge = STATUS_BADGES[deal.status] || {
              label: deal.status,
              cls: 'bg-slate-100 text-slate-600 border-slate-200',
            };
            const isInvited = deal.status === 'invited';
            return (
              <div
                key={deal.id}
                onClick={() => openDrawer(deal)}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:border-blue-300 transition cursor-pointer flex flex-col justify-between gap-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {st.name || st.startup_name || 'Startup'}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full border font-semibold text-[11px] shrink-0 ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {st.sector || 'General'} {st.stage ? `• ${st.stage}` : ''}
                  </p>
                  {deal.message && (
                    <p className="text-slate-600 line-clamp-2">{deal.message}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-400 tabular-nums">
                    {new Date(deal.created_at).toLocaleDateString()}
                  </span>
                  {isInvited ? (
                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={busy || (deal.nda_required && !deal.signed_doc_url)}
                        onClick={() =>
                          deal.nda_required && !deal.signed_doc_url
                            ? openDrawer(deal)
                            : handleAcceptDeal(deal)
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectReason('');
                          setRejectModalDeal(deal);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  ) : deal.status === 'expired' ? (
                    <span className="text-slate-400 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Expired
                    </span>
                  ) : (
                    <span className="font-semibold text-blue-600">View Details →</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Deal Drawer */}
      {activeDeal && (
        <div
          onClick={() => setActiveDeal(null)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-[540px] h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {activeDeal.startups?.name || activeDeal.startups?.startup_name || 'Startup'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                      (STATUS_BADGES[activeDeal.status] || {
                        label: activeDeal.status,
                        cls: 'bg-slate-100 text-slate-600 border-slate-200',
                      }).cls
                    }`}
                  >
                    {(STATUS_BADGES[activeDeal.status] || { label: activeDeal.status }).label}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {activeDeal.startups?.sector || 'General'}
                  {activeDeal.startups?.stage ? ` • ${activeDeal.startups.stage}` : ''}
                  {activeDeal.organizations?.name ? ` • ${activeDeal.organizations.name}` : ''}
                  {` • Invited ${new Date(activeDeal.created_at).toLocaleDateString()}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDeal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {activeDeal.message && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">
                    Incubator Message
                  </p>
                  <p className="text-slate-700 leading-relaxed">{activeDeal.message}</p>
                </div>
              )}

              {activeDeal.nda_required && !activeDeal.signed_doc_url ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-800 font-semibold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>NDA / MOU Required Before Viewing Profile</span>
                  </div>
                  <p className="text-amber-800/90">
                    Download the NDA/MOU and upload your signed PDF to unlock the shared startup
                    profile sections.
                  </p>

                  {activeDeal.nda_doc_url && (
                    <button
                      type="button"
                      onClick={() => handleDownloadNda(activeDeal)}
                      className="h-8 px-3 rounded-lg border border-amber-300 bg-white text-amber-800 font-semibold inline-flex items-center gap-1.5 hover:bg-amber-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download NDA Document</span>
                    </button>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Upload Signed PDF (max 10 MB) *
                    </label>
                    <label className="flex items-center justify-between p-3 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer">
                      <div className="flex items-center gap-2 truncate text-slate-700">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="truncate">Choose signed.pdf</span>
                      </div>
                      {uploadingSigned ? (
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      ) : (
                        <Upload className="w-4 h-4 text-slate-400" />
                      )}
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        disabled={uploadingSigned}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadSignedNda(activeDeal, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {hasSection(activeDeal, 'Overview') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">
                        Overview
                      </h4>
                      <p className="text-slate-700">
                        {activeDeal.startups?.description ||
                          activeDeal.startups?.tagline ||
                          'No overview provided.'}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div>
                          <span className="text-slate-400">Sector: </span>
                          <span className="font-semibold text-slate-800">
                            {activeDeal.startups?.sector || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Stage: </span>
                          <span className="font-semibold text-slate-800">
                            {activeDeal.startups?.stage || '—'}
                          </span>
                        </div>
                      </div>
                      {activeDeal.startups?.website && (
                        <a
                          href={activeDeal.startups.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                        >
                          <span>Website</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {hasSection(activeDeal, 'Team') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">Team</h4>
                      <p className="text-slate-700">
                        Founder:{' '}
                        <span className="font-semibold text-slate-900">
                          {activeDeal.startups?.founder_name || '—'}
                        </span>
                      </p>
                      <p className="text-slate-700">
                        Team Size:{' '}
                        <span className="font-semibold text-slate-900">
                          {activeDeal.startups?.team_size ?? '—'}
                        </span>
                      </p>
                    </div>
                  )}

                  {hasSection(activeDeal, 'Funding') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">
                        Funding
                      </h4>
                      <p className="text-slate-700">
                        Stage / Raise:{' '}
                        <span className="font-semibold text-slate-900">
                          {activeDeal.startups?.funding_stage || activeDeal.startups?.stage || '—'}
                        </span>
                      </p>
                      <p className="text-slate-700">
                        Raised / Target:{' '}
                        <span className="font-semibold text-slate-900">
                          {activeDeal.startups?.funding_raised || activeDeal.startups?.funding_amount
                            ? `$${Number(
                                activeDeal.startups?.funding_raised ||
                                  activeDeal.startups?.funding_amount
                              ).toLocaleString()}`
                            : '—'}
                        </span>
                      </p>
                    </div>
                  )}

                  {hasSection(activeDeal, 'Business') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">
                        Business
                      </h4>
                      <p className="text-slate-700">
                        {activeDeal.startups?.business_model ||
                          activeDeal.startups?.problem_statement ||
                          activeDeal.startups?.solution_description ||
                          activeDeal.startups?.solution ||
                          'No business details provided.'}
                      </p>
                    </div>
                  )}

                  {hasSection(activeDeal, 'Documents') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">
                        Documents
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {activeDeal.startups?.pitch_deck_url && (
                          <a
                            href={activeDeal.startups.pitch_deck_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-blue-600 font-semibold hover:bg-slate-50 inline-flex items-center gap-1"
                          >
                            <span>Pitch Deck</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {activeDeal.startups?.business_plan_url && (
                          <a
                            href={activeDeal.startups.business_plan_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-blue-600 font-semibold hover:bg-slate-50 inline-flex items-center gap-1"
                          >
                            <span>Business Plan</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {!activeDeal.startups?.pitch_deck_url &&
                          !activeDeal.startups?.business_plan_url && (
                            <span className="text-slate-400">No documents attached.</span>
                          )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            {activeDeal.status === 'invited' && (
              <div className="sticky bottom-0 px-6 py-4 border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={busy || (activeDeal.nda_required && !activeDeal.signed_doc_url)}
                  onClick={() => handleAcceptDeal(activeDeal)}
                  className="flex-1 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRejectReason('');
                    setRejectModalDeal(activeDeal);
                  }}
                  className="h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalDeal && (
        <div
          onClick={() => setRejectModalDeal(null)}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Reject Deal Invite</h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Share a brief reason..."
                className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-rose-500 resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalDeal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !rejectReason.trim()}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Reject</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[70] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
