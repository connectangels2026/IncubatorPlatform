'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import StartupDashboard from '@/frontend/components/startup-dashboard/StartupDashboard';

interface DealRow {
  id: string;
  investor_id: string;
  startup_id: string;
  incubator_id: string;
  status: string;
  message: string | null;
  shared_sections: string[];
  mou_url: string | null;
  nda_doc_url: string | null;
  investor_doc_url: string | null;
  reject_reason: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  created_at: string;
  startups: Record<string, any> | null;
  organizations?: { name?: string | null; auth_user_id?: string | null } | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  invited: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewing: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  accepted: { label: 'Accepted', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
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
  const [viewStartupDeal, setViewStartupDeal] = useState<DealRow | null>(null);
  const [sharedStartup, setSharedStartup] = useState<any>(null);
  const [loadingShared, setLoadingShared] = useState(false);
  const [acceptModalDeal, setAcceptModalDeal] = useState<DealRow | null>(null);
  const [signedFile, setSignedFile] = useState<File | null>(null);
  const [rejectModalDeal, setRejectModalDeal] = useState<DealRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const invalidateCache = async (investorId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    await fetch(`/api/v1/investor/deals?investor_id=${investorId}`, {
      method: 'DELETE',
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    }).catch(() => {});
  };

  const loadDeals = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      let rows: DealRow[] = [];
      const { data: { session } } = await supabase.auth.getSession();
      const cacheRes = await fetch(`/api/v1/investor/deals?investor_id=${id}&scope=invites`, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      }).catch(() => null);

      if (cacheRes?.ok) {
        const json = await cacheRes.json();
        if (json?.success && Array.isArray(json.data)) {
          rows = json.data as DealRow[];
        }
      }

      if (rows.length === 0 && !cacheRes?.ok) {
        const { data, error } = await supabase
          .from('deals')
          .select('*, startups(*), organizations(name, auth_user_id)')
          .eq('investor_id', id)
          .in('status', [
            'invited',
            'viewing',
            'accepted',
            'in_talks',
            'term_sheet',
            'closed',
            'rejected',
            'expired',
          ])
          .order('created_at', { ascending: false });

        if (error) {
          showToast(error.message, 'error');
          return;
        }
        rows = (data || []) as DealRow[];
      }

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

  const notifyIncubator = async (deal: DealRow, action: 'accepted' | 'rejected') => {
    const recipientUserId = deal.organizations?.auth_user_id;
    if (!recipientUserId) return;
    const startupTitle = deal.startups?.name || deal.startups?.startup_name || 'Startup';
    await supabase
      .from('notifications')
      .insert({
        user_id: recipientUserId,
        organization_id: deal.incubator_id,
        title: `Deal Invite ${action === 'accepted' ? 'Accepted' : 'Rejected'}`,
        message: `Investor ${action} the introduction for ${startupTitle}.`,
        type: 'deal_update',
        is_read: false,
      })
      .then(() => {}, () => {});
  };

  const handleViewStartup = async (deal: DealRow) => {
    setViewStartupDeal(deal);
    setSharedStartup(null);
    setLoadingShared(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `/api/v1/investor/deals?investor_id=${id}&startup_id=${deal.startup_id}`,
        {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        showToast(json?.error || 'You do not have access to this startup', 'error');
        setViewStartupDeal(null);
        return;
      }
      setSharedStartup(json.data);

      if (deal.status === 'invited' && !deal.viewed_at) {
        const nowIso = new Date().toISOString();
        await supabase
          .from('deals')
          .update({ viewed_at: nowIso, updated_at: nowIso })
          .eq('id', deal.id);
        setDeals((prev) =>
          prev.map((d) => (d.id === deal.id ? { ...d, viewed_at: nowIso } : d))
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load startup', 'error');
      setViewStartupDeal(null);
    } finally {
      setLoadingShared(false);
    }
  };

  const handleViewMou = async (deal: DealRow) => {
    const path = deal.mou_url || deal.nda_doc_url;
    if (!path) {
      showToast('No MOU uploaded for this deal', 'error');
      return;
    }
    const { data, error } = await supabase.storage
      .from('deal-docs')
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Could not open MOU', 'error');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noreferrer');
  };

  const handleAcceptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptModalDeal) return;
    if (!signedFile) {
      showToast('Please upload the signed document PDF', 'error');
      return;
    }
    const isPdf =
      signedFile.type === 'application/pdf' || signedFile.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('PDF files only', 'error');
      return;
    }
    if (signedFile.size > 10 * 1024 * 1024) {
      showToast('File must be 10 MB or less', 'error');
      return;
    }

    setBusy(true);
    try {
      const path = `${acceptModalDeal.id}/signed.pdf`;
      const { error: upErr } = await supabase.storage
        .from('deal-docs')
        .upload(path, signedFile, { upsert: true, contentType: 'application/pdf' });
      if (upErr) throw upErr;

      const nowIso = new Date().toISOString();
      const { error: dbErr } = await supabase
        .from('deals')
        .update({
          investor_doc_url: path,
          signed_doc_url: path,
          status: 'accepted',
          accepted_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', acceptModalDeal.id);
      if (dbErr) throw dbErr;

      await notifyIncubator(acceptModalDeal, 'accepted');
      await invalidateCache(String(id));
      showToast('Deal accepted & signed document uploaded');
      setAcceptModalDeal(null);
      setSignedFile(null);
      await loadDeals();
    } catch (err: any) {
      showToast(err?.message || 'Failed to accept deal', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalDeal) return;
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({
          status: 'rejected',
          reject_reason: rejectReason.trim() || null,
          updated_at: nowIso,
        })
        .eq('id', rejectModalDeal.id);
      if (error) throw error;

      await notifyIncubator(rejectModalDeal, 'rejected');
      await invalidateCache(String(id));
      showToast('Deal invite rejected');
      setRejectModalDeal(null);
      setRejectReason('');
      await loadDeals();
    } catch (err: any) {
      showToast(err?.message || 'Failed to reject invite', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Deal Invites</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Review startup introductions, inspect shared dashboards, view MOUs, and accept or reject invites.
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
            const hasMou = Boolean(deal.mou_url || deal.nda_doc_url);

            return (
              <div
                key={deal.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between gap-4 text-xs"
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
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Invited {new Date(deal.created_at).toLocaleDateString()}
                  </p>
                  {deal.message && (
                    <p className="text-slate-600 line-clamp-2">{deal.message}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleViewStartup(deal)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500" />
                    <span>View Startup</span>
                  </button>

                  {hasMou && (
                    <button
                      type="button"
                      onClick={() => handleViewMou(deal)}
                      className="h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>View MOU</span>
                    </button>
                  )}

                  {isInvited && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setSignedFile(null);
                          setAcceptModalDeal(deal);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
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
                        className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {deal.status === 'expired' && (
                    <span className="text-slate-400 inline-flex items-center gap-1 ml-auto">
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

      {/* Read-Only Startup Dashboard Modal */}
      {viewStartupDeal && (
        <div
          onClick={() => setViewStartupDeal(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <span className="text-xs font-bold text-slate-700">
                {viewStartupDeal.startups?.name ||
                  viewStartupDeal.startups?.startup_name ||
                  'Startup'}{' '}
                — Shared Sections ({(viewStartupDeal.shared_sections || []).join(', ') || 'Overview'})
              </span>
              <button
                type="button"
                onClick={() => setViewStartupDeal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {loadingShared || !sharedStartup ? (
                <div className="h-full flex items-center justify-center py-20 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <StartupDashboard
                  startupId={viewStartupDeal.startup_id}
                  initialStartup={sharedStartup}
                  readOnly={true}
                  allowedSections={viewStartupDeal.shared_sections}
                  onClose={() => {
                    setViewStartupDeal(null);
                    setSharedStartup(null);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Accept Modal (Required Signed Document Upload) */}
      {acceptModalDeal && (
        <div
          onClick={() => setAcceptModalDeal(null)}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAcceptSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Accept Invite —{' '}
              {acceptModalDeal.startups?.name ||
                acceptModalDeal.startups?.startup_name ||
                'Startup'}
            </h3>
            <p className="text-slate-600">
              Upload your signed MOU document (PDF, max 10 MB) to accept this introduction.
            </p>
            <label className="flex items-center justify-between p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
              <div className="flex items-center gap-2 truncate text-slate-700">
                <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">
                  {signedFile ? signedFile.name : 'Upload signed PDF *'}
                </span>
              </div>
              <Upload className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => setSignedFile(e.target.files?.[0] || null)}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcceptModalDeal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !signedFile}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Upload &amp; Accept</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Modal (Optional Reason) */}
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
              <label className="block font-semibold text-slate-700 mb-1">
                Reason (optional)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Share a brief reason (optional)..."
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
                disabled={busy}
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
