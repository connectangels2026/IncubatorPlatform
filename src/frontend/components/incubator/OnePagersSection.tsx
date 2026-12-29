'use client';

import React, { useEffect, useState } from 'react';
import { BellRing, Check, Copy, Download, Eye, FileText, Link2, Loader2, Trash2, X } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import StartupLogo from '@/frontend/components/ui/StartupLogo';
import { isOnePagerUpdateDue } from '@/shared/compliance';
import {
  OnePagerStartupData,
  OnePagerSurveyData,
  downloadInvestorOnePagerPdf,
  formatOnePagerDate,
  formatTractionText,
} from './onePagerPdf';

interface ShareRecord {
  id: string;
  startup_id: string;
  token: string;
  expires_at?: string;
  revoked?: boolean;
}

export const OnePagersSection: React.FC = () => {
  const PAGE_SIZE = 12;
  const [startups, setStartups] = useState<OnePagerStartupData[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [sharesByStartup, setSharesByStartup] = useState<Record<string, ShareRecord>>({});
  const [surveysByStartup, setSurveysByStartup] = useState<Record<string, OnePagerSurveyData>>({});
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<OnePagerStartupData | null>(null);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);
  const [shareBusyId, setShareBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isLocalDev =
    typeof window !== 'undefined' &&
    process.env.NODE_ENV !== 'production' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const stRes = await apiClient.get('/startups', { params: { page, limit: PAGE_SIZE } });
        const list: OnePagerStartupData[] = Array.isArray(stRes.data?.data) ? stRes.data.data : [];
        if (!active) return;
        setStartups(list);
        setTotal(typeof stRes.data?.total === 'number' ? stRes.data.total : list.length);
        if (list.length > 0) {
          const ids = list.map((s) => s.id).filter(Boolean).join(',');
          const metaRes = await apiClient
            .get('/incubator/one-pager-shares', { params: ids ? { startup_ids: ids } : undefined })
            .catch(() => null);
          if (active && metaRes?.data?.success) {
            setSharesByStartup(metaRes.data.shares || {});
            setSurveysByStartup(metaRes.data.latestSurveys || {});
          }
        } else {
          setSharesByStartup({});
          setSurveysByStartup({});
        }
      } catch {
        if (active) {
          setStartups([]);
          setTotal(0);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [page]);

  const handleSendReminders = async () => {
    if (sendingReminders) return;
    setSendingReminders(true);
    setReminderMsg(null);
    try {
      const res = await apiClient.post('/cron/one-pager-reminder');
      if (res.data?.success) {
        setReminderMsg(`Reminders sent: ${res.data.sent ?? 0} (skipped: ${res.data.skipped ?? 0})`);
      }
    } catch (err: any) {
      setReminderMsg(err?.response?.data?.error || 'Failed to send reminders');
    } finally {
      setSendingReminders(false);
    }
  };

  const handleCreateShare = async (startupId: string) => {
    setShareBusyId(startupId);
    try {
      const res = await apiClient.post('/incubator/one-pager-shares', { startup_id: startupId });
      if (res.data?.success && res.data?.data) {
        const created: ShareRecord = res.data.data;
        setSharesByStartup((prev) => ({ ...prev, [startupId]: created }));
        const url = `${window.location.origin}/share/one-pager/${created.token}`;
        await navigator.clipboard?.writeText(url).catch(() => {});
        setCopiedId(startupId);
        setTimeout(() => setCopiedId((c) => (c === startupId ? null : c)), 2000);
      }
    } catch {
      // Ignore error
    } finally {
      setShareBusyId(null);
    }
  };

  const handleCopyShare = async (startupId: string, token: string) => {
    const url = `${window.location.origin}/share/one-pager/${token}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(startupId);
    setTimeout(() => setCopiedId((c) => (c === startupId ? null : c)), 2000);
  };

  const handleRevokeShare = async (startupId: string, shareId: string) => {
    setShareBusyId(startupId);
    try {
      const res = await apiClient.patch('/incubator/one-pager-shares', { id: shareId });
      if (res.data?.success) {
        setSharesByStartup((prev) => {
          const next = { ...prev };
          delete next[startupId];
          return next;
        });
      }
    } catch {
      // Ignore error
    } finally {
      setShareBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">One-Pagers</h2>
          <p className="text-xs text-slate-500">
            Investor one-pagers and annual freshness status across your cohort.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {reminderMsg && (
            <span className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              {reminderMsg}
            </span>
          )}
          {isLocalDev && (
            <button
              type="button"
              onClick={handleSendReminders}
              disabled={sendingReminders}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
            >
              {sendingReminders ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>Send reminders now</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading one-pagers...</span>
        </div>
      ) : startups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
          No startups found in this incubator yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {startups.map((s) => {
            const name = s.startup_name || s.name || 'Startup';
            const effectiveUpdatedAt = s.one_pager_updated_at || s.updated_at || s.created_at;
            const due = isOnePagerUpdateDue(effectiveUpdatedAt);
            const lastDate = formatOnePagerDate(effectiveUpdatedAt);
            const share = sharesByStartup[s.id];

            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-sm transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StartupLogo
                        logoUrl={s.logo_url}
                        name={name}
                        logoColor={s.logo_color}
                        initials={s.initials}
                        className="w-9 h-9"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">{name}</h3>
                        <p className="text-[11px] text-slate-500 truncate">
                          {s.sector || 'General'} • {s.stage || 'Idea'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        due
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {due ? 'Update due' : 'Up to date'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Last updated: <span className="font-medium text-slate-700">{lastDate}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewing(s)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadInvestorOnePagerPdf(s, surveysByStartup[s.id])}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                  </div>

                  {!share ? (
                    <button
                      type="button"
                      disabled={shareBusyId === s.id}
                      onClick={() => handleCreateShare(s.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer disabled:opacity-60"
                    >
                      {shareBusyId === s.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      <span>Share link</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyShare(s.id, share.token)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium transition cursor-pointer"
                      >
                        {copiedId === s.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === s.id ? 'Copied' : 'Copy link'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={shareBusyId === s.id}
                        onClick={() => handleRevokeShare(s.id, share.id)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium transition cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">
            Page {page} of {Math.ceil(total / PAGE_SIZE)}
          </span>
          <button
            type="button"
            disabled={page >= Math.ceil(total / PAGE_SIZE) || loading}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}

      {/* Investor One-Pager Modal */}
      {viewing && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setViewing(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <StartupLogo
                  logoUrl={viewing.logo_url}
                  name={viewing.startup_name || viewing.name || 'Startup'}
                  logoColor={viewing.logo_color}
                  initials={viewing.initials}
                  className="w-11 h-11"
                />
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 truncate">
                    {viewing.startup_name || viewing.name || 'Startup'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {viewing.tagline || 'Investor one-pager overview'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block text-[11px]">Funding Ask</span>
                <span className="font-semibold text-slate-900">
                  {viewing.funding_ask ? `$${Number(viewing.funding_ask).toLocaleString()}` : 'Not specified'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block text-[11px]">Funding Raised</span>
                <span className="font-semibold text-slate-900">
                  ${Number(viewing.funding_raised || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500 block text-[11px]">Team</span>
                <span className="font-semibold text-slate-900">
                  {viewing.founder_name || 'Founder'} ({surveysByStartup[viewing.id]?.team_size || viewing.team_size || 1})
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <h4 className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>Problem</span>
                </h4>
                <p className="text-slate-600 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                  {viewing.problem_statement || viewing.description || 'Not provided.'}
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 mb-1">Solution</h4>
                <p className="text-slate-600 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                  {viewing.solution_description || 'Not provided.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
                  <h4 className="font-semibold text-slate-900 mb-1">Market Size</h4>
                  <p className="text-slate-600">{viewing.target_market || 'Not provided.'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
                  <h4 className="font-semibold text-slate-900 mb-1">Business Model</h4>
                  <p className="text-slate-600">{viewing.business_model || 'Not provided.'}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
                  <h4 className="font-semibold text-slate-900 mb-1">Traction (Latest Survey)</h4>
                  <p className="text-slate-600">{formatTractionText(surveysByStartup[viewing.id])}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100">
                  <h4 className="font-semibold text-slate-900 mb-1">Contact</h4>
                  <p className="text-slate-600 truncate">
                    {viewing.contact_email || viewing.founder_email || '—'}
                    {viewing.website ? ` • ${viewing.website}` : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => downloadInvestorOnePagerPdf(viewing, surveysByStartup[viewing.id])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
