'use client';

import React, { useEffect, useState } from 'react';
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
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const STATUS_BADGES: Record<string, string> = {
  invited: 'bg-blue-50 text-blue-700 border-blue-200',
  viewing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  in_talks: 'bg-amber-50 text-amber-700 border-amber-200',
  term_sheet: 'bg-purple-50 text-purple-700 border-purple-200',
  closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function IntroducedStartupsPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [activeDeal, setActiveDeal] = useState<DealRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingSigned, setUploadingSigned] = useState(false);
  const [signedPath, setSignedPath] = useState('');
  const [rejectModalDeal, setRejectModalDeal] = useState<DealRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const { data, error } = await supabase
          .from('deals')
          .select('*, startups(*)')
          .eq('investor_id', id)
          .in('status', ['invited', 'viewing', 'in_talks', 'term_sheet', 'closed'])
          .order('created_at', { ascending: false });

        if (!active) return;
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

        const normalized = rows.map((d) =>
          expiredIds.includes(d.id) ? { ...d, status: 'expired' } : d
        );
        setDeals(normalized);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const openDrawer = (deal: DealRow) => {
    setActiveDeal(deal);
    setSignedPath(deal.signed_doc_url || '');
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

  const handleUploadSignedNda = async (dealId: string, file: File) => {
    setUploadingSigned(true);
    try {
      const path = `${dealId}/signed.pdf`;
      const { error } = await supabase.storage
        .from('deal-docs')
        .upload(path, file, { upsert: true });
      if (error) throw error;
      setSignedPath(path);
      showToast('Signed NDA uploaded');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload signed NDA', 'error');
    } finally {
      setUploadingSigned(false);
    }
  };

  const handleConfirmInterest = async (deal: DealRow) => {
    if (deal.nda_required && !signedPath) {
      showToast('Please upload the signed NDA PDF first', 'error');
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({
          status: 'viewing',
          viewed_at: nowIso,
          signed_doc_url: signedPath || deal.signed_doc_url || null,
          updated_at: nowIso,
        })
        .eq('id', deal.id);
      if (error) throw error;

      const updated: DealRow = {
        ...deal,
        status: 'viewing',
        viewed_at: nowIso,
        signed_doc_url: signedPath || deal.signed_doc_url || null,
      };
      setDeals((prev) => prev.map((d) => (d.id === deal.id ? updated : d)));
      setActiveDeal(updated);
      showToast('Interest confirmed — startup profile unlocked');
    } catch (err: any) {
      showToast(err?.message || 'Failed to confirm interest', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptDeal = async (deal: DealRow) => {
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

      const updated: DealRow = { ...deal, status: 'in_talks', accepted_at: nowIso };
      setDeals((prev) => prev.map((d) => (d.id === deal.id ? updated : d)));
      setActiveDeal(updated);
      showToast('Startup moved to In Talks');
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

      setDeals((prev) => prev.filter((d) => d.id !== rejectModalDeal.id));
      if (activeDeal?.id === rejectModalDeal.id) setActiveDeal(null);
      setRejectModalDeal(null);
      setRejectReason('');
      showToast('Deal declined');
    } catch (err: any) {
      showToast(err?.message || 'Failed to decline deal', 'error');
    } finally {
      setBusy(false);
    }
  };

  const hasSection = (deal: DealRow, name: string) =>
    (deal.shared_sections || []).some((s) => s.toLowerCase() === name.toLowerCase());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Introduced Startups</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Review startup introductions from incubators and manage your interest.
        </p>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : deals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
          No startup introductions yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {deals.map((deal) => {
            const st = deal.startups || {};
            const isExpired = deal.status === 'expired';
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
                      className={`px-2 py-0.5 rounded-full border font-semibold text-[11px] capitalize shrink-0 ${
                        STATUS_BADGES[deal.status] || 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {deal.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {st.sector || 'General'} {st.stage ? `• ${st.stage}` : ''}
                  </p>
                  {deal.message && (
                    <p className="text-slate-600 line-clamp-2">{deal.message}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-400 tabular-nums">
                    {new Date(deal.created_at).toLocaleDateString()}
                  </span>
                  {!isExpired ? (
                    <span className="font-semibold text-blue-600">Open Details →</span>
                  ) : (
                    <span className="text-slate-400 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Expired
                    </span>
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
            className="bg-white w-full sm:max-w-[520px] h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {activeDeal.startups?.name || activeDeal.startups?.startup_name || 'Startup'}
                </h3>
                <span
                  className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                    STATUS_BADGES[activeDeal.status] || 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activeDeal.status.replace('_', ' ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDeal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {activeDeal.message && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">
                    Introduction Note
                  </p>
                  <p className="text-slate-700 leading-relaxed">{activeDeal.message}</p>
                </div>
              )}

              {/* Status: Invited */}
              {activeDeal.status === 'invited' && (
                <div className="space-y-4">
                  {activeDeal.nda_required && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                      <div className="flex items-center gap-2 text-amber-800 font-semibold">
                        <ShieldCheck className="w-4 h-4" />
                        <span>NDA / MOU Required Before Viewing</span>
                      </div>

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
                          Upload Signed NDA (PDF) *
                        </label>
                        <label className="flex items-center justify-between p-3 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer">
                          <div className="flex items-center gap-2 truncate text-slate-700">
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="truncate">
                              {signedPath ? 'Signed PDF uploaded' : 'Choose signed.pdf'}
                            </span>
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
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSignedNda(activeDeal.id, f);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={busy || (activeDeal.nda_required && !signedPath)}
                      onClick={() => handleConfirmInterest(activeDeal)}
                      className="flex-1 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Confirm Interest</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectReason('');
                        setRejectModalDeal(activeDeal);
                      }}
                      className="h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {/* Status: Viewing / In Talks / Term Sheet / Closed -> Show ONLY shared_sections */}
              {['viewing', 'in_talks', 'term_sheet', 'closed'].includes(activeDeal.status) && (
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
                        Target / Raised:{' '}
                        <span className="font-semibold text-slate-900">
                          {activeDeal.startups?.funding_amount
                            ? `$${Number(activeDeal.startups.funding_amount).toLocaleString()}`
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
                          activeDeal.startups?.solution ||
                          'Business details shared with approved viewers.'}
                      </p>
                    </div>
                  )}

                  {hasSection(activeDeal, 'Documents') && (
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-[11px] font-semibold uppercase text-slate-400">
                        Documents
                      </h4>
                      <p className="text-slate-600">
                        {activeDeal.startups?.pitch_deck_url ? (
                          <a
                            href={activeDeal.startups.pitch_deck_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 font-semibold hover:underline inline-flex items-center gap-1"
                          >
                            <span>View Pitch Deck</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          'No documents attached.'
                        )}
                      </p>
                    </div>
                  )}

                  {activeDeal.status === 'viewing' && (
                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAcceptDeal(activeDeal)}
                        className="flex-1 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Accept (Move to In Talks)</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectReason('');
                          setRejectModalDeal(activeDeal);
                        }}
                        className="h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject / Decline Reason Modal */}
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
            <h3 className="text-sm font-bold text-slate-900">Decline Introduction</h3>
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
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Confirm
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
