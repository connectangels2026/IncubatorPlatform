'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, ExternalLink, FileText, Loader2, Upload } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const STAGE_BADGES: Record<string, { label: string; cls: string }> = {
  invited: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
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

export default function InvestorDealsPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<any[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [closeModalDeal, setCloseModalDeal] = useState<any>(null);
  const [amount, setAmount] = useState('');
  const [closedAt, setClosedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [equityPercent, setEquityPercent] = useState('');
  const [agreementFile, setAgreementFile] = useState<File | null>(null);
  const [closingDeal, setClosingDeal] = useState(false);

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
          .select(
            'id, status, amount, invested_amount, equity_percent, closed_at, term_sheet_url, agreement_url, updated_at, startups(id, name, startup_name, sector, stage)'
          )
          .eq('investor_id', id)
          .order('updated_at', { ascending: false });
        if (!active) return;
        if (error) showToast(error.message, 'error');
        else setDeals(data || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const moveStage = async (dealId: string, nextStatus: string) => {
    setUpdatingId(dealId);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({ status: nextStatus, updated_at: nowIso })
        .eq('id', dealId)
        .eq('investor_id', id);

      if (error) throw error;
      setDeals((prev) =>
        prev.map((d) =>
          d.id === dealId ? { ...d, status: nextStatus, updated_at: nowIso } : d
        )
      );
      showToast(`Deal moved to ${STAGE_BADGES[nextStatus]?.label || nextStatus}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update deal', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleViewDoc = async (path: string) => {
    const { data, error } = await supabase.storage
      .from('deal-docs')
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      showToast(error?.message || 'Could not open document', 'error');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noreferrer');
  };

  const handleCloseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    const eq = Number(equityPercent);
    if (!closeModalDeal || !amt || amt <= 0) {
      showToast('Enter a valid amount', 'error');
      return;
    }
    if (!closedAt) {
      showToast('Select a closing date', 'error');
      return;
    }
    if (Number.isNaN(eq) || eq <= 0 || eq > 100) {
      showToast('Enter a valid equity % (0–100)', 'error');
      return;
    }
    if (!agreementFile) {
      showToast('Please upload the signed agreement PDF', 'error');
      return;
    }
    const isPdf =
      agreementFile.type === 'application/pdf' ||
      agreementFile.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('PDF files only', 'error');
      return;
    }
    if (agreementFile.size > 10 * 1024 * 1024) {
      showToast('Agreement PDF must be 10 MB or less', 'error');
      return;
    }

    setClosingDeal(true);
    try {
      const path = `${closeModalDeal.id}/agreement.pdf`;
      const { error: upErr } = await supabase.storage
        .from('deal-docs')
        .upload(path, agreementFile, { upsert: true, contentType: 'application/pdf' });
      if (upErr) throw upErr;

      const nowIso = new Date().toISOString();
      const { error: dbErr } = await supabase
        .from('deals')
        .update({
          status: 'closed',
          amount: amt,
          invested_amount: amt,
          equity_percent: eq,
          closed_at: closedAt,
          agreement_url: path,
          updated_at: nowIso,
        })
        .eq('id', closeModalDeal.id)
        .eq('investor_id', id);
      if (dbErr) throw dbErr;

      setDeals((prev) =>
        prev.map((d) =>
          d.id === closeModalDeal.id
            ? {
                ...d,
                status: 'closed',
                amount: amt,
                invested_amount: amt,
                equity_percent: eq,
                closed_at: closedAt,
                agreement_url: path,
                updated_at: nowIso,
              }
            : d
        )
      );
      const { data: { session } } = await supabase.auth.getSession();
      fetch(`/api/v1/investor/deals?investor_id=${id}`, {
        method: 'DELETE',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      }).catch(() => {});
      showToast('Deal submitted for incubator confirmation');
      setCloseModalDeal(null);
      setAmount('');
      setEquityPercent('');
      setAgreementFile(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to close deal', 'error');
    } finally {
      setClosingDeal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Deal Management</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Advance deals from In Talks → Term Sheet → Closed (confirmed by incubator) or Dropped.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : deals.length === 0 ? (
          <div className="py-14 text-center text-slate-400">
            No deals yet. Open Deal Invites to review introductions.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector / Stage</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Amount / Equity</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deals.map((d) => {
                const badge = STAGE_BADGES[d.status] || {
                  label: d.status,
                  cls: 'bg-slate-100 text-slate-600 border-slate-200',
                };
                const amtVal = d.amount ?? d.invested_amount;
                const canTermSheet = d.status === 'accepted' || d.status === 'in_talks';
                const canClose = d.status === 'term_sheet';
                const canDrop = ['accepted', 'in_talks', 'term_sheet'].includes(d.status);

                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {d.startups?.name || d.startups?.startup_name || 'Startup'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {d.startups?.sector || '—'} • {d.startups?.stage || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 tabular-nums">
                      {amtVal ? `$${Number(amtVal).toLocaleString()}` : '—'}
                      {d.equity_percent ? ` • ${d.equity_percent}%` : ''}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                        {d.term_sheet_url && (
                          <button
                            type="button"
                            onClick={() => handleViewDoc(d.term_sheet_url)}
                            className="h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>View term sheet</span>
                          </button>
                        )}
                        {d.agreement_url && (
                          <button
                            type="button"
                            onClick={() => handleViewDoc(d.agreement_url)}
                            className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>View agreement</span>
                          </button>
                        )}
                        {canTermSheet && (
                          <button
                            type="button"
                            disabled={updatingId === d.id}
                            onClick={() => moveStage(d.id, 'term_sheet')}
                            className="h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Term Sheet
                          </button>
                        )}
                        {canClose && (
                          <button
                            type="button"
                            disabled={updatingId === d.id}
                            onClick={() => {
                              setAmount('');
                              setEquityPercent('');
                              setClosedAt(new Date().toISOString().slice(0, 10));
                              setAgreementFile(null);
                              setCloseModalDeal(d);
                            }}
                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Close Deal
                          </button>
                        )}
                        {canDrop && (
                          <button
                            type="button"
                            disabled={updatingId === d.id}
                            onClick={() => moveStage(d.id, 'dropped')}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Drop
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {closeModalDeal && (
        <div
          onClick={() => setCloseModalDeal(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCloseSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Close Deal —{' '}
              {closeModalDeal.startups?.name ||
                closeModalDeal.startups?.startup_name ||
                'Startup'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount (USD) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="50000"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Equity % *</label>
                <input
                  type="number"
                  min={0.01}
                  max={100}
                  step="0.01"
                  required
                  value={equityPercent}
                  onChange={(e) => setEquityPercent(e.target.value)}
                  placeholder="5"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Closing Date *</label>
              <input
                type="date"
                required
                value={closedAt}
                onChange={(e) => setClosedAt(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Signed Agreement (PDF, max 10 MB) *
              </label>
              <label className="flex items-center justify-between p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                <div className="flex items-center gap-2 truncate text-slate-700">
                  <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {agreementFile ? agreementFile.name : 'Choose agreement.pdf'}
                  </span>
                </div>
                <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => setAgreementFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalDeal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={closingDeal}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {closingDeal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Close</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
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
