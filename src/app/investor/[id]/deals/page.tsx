'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, ExternalLink, FileText, Loader2, Upload } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const STAGE_BADGES: Record<string, string> = {
  invited: 'bg-blue-50 text-blue-700 border-blue-200',
  viewing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  in_talks: 'bg-amber-50 text-amber-700 border-amber-200',
  term_sheet: 'bg-purple-50 text-purple-700 border-purple-200',
  closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function InvestorDealsPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<any[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [closeModalDeal, setCloseModalDeal] = useState<any>(null);
  const [investedAmount, setInvestedAmount] = useState('');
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
          .select('id, status, invested_amount, term_sheet_url, agreement_url, updated_at, startups(id, name, sector, stage)')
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

  const moveStage = async (dealId: string, nextStatus: string, amount?: number) => {
    setUpdatingId(dealId);
    try {
      const updates: Record<string, any> = {
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      if (amount !== undefined) updates.invested_amount = amount;

      const { error } = await supabase
        .from('deals')
        .update(updates)
        .eq('id', dealId)
        .eq('investor_id', id);

      if (error) throw error;
      setDeals((prev) =>
        prev.map((d) =>
          d.id === dealId
            ? {
                ...d,
                status: nextStatus,
                invested_amount: amount ?? d.invested_amount,
                updated_at: updates.updated_at,
              }
            : d
        )
      );
      showToast(`Deal moved to ${nextStatus.replace('_', ' ')}`);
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
    const amt = Number(investedAmount);
    if (!closeModalDeal || !amt || amt <= 0) {
      showToast('Enter a valid invested amount', 'error');
      return;
    }
    if (!agreementFile) {
      showToast('Please upload the signed investment agreement PDF', 'error');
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
          invested_amount: amt,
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
                invested_amount: amt,
                agreement_url: path,
                updated_at: nowIso,
              }
            : d
        )
      );
      showToast('Deal closed & agreement uploaded');
      setCloseModalDeal(null);
      setInvestedAmount('');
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
          Advance active deals from In Talks to Term Sheet and Closed.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : deals.length === 0 ? (
          <div className="py-14 text-center text-slate-400">
            No deals yet. Open Introduced Startups to review introductions.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector / Stage</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Invested</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deals.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {d.startups?.name || 'Startup'}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {d.startups?.sector || '—'} • {d.startups?.stage || '—'}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] capitalize ${
                        STAGE_BADGES[d.status] || 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {d.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 tabular-nums">
                    {d.invested_amount
                      ? `$${Number(d.invested_amount).toLocaleString()}`
                      : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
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
                      {d.status === 'in_talks' && (
                        <button
                          type="button"
                          disabled={updatingId === d.id}
                          onClick={() => moveStage(d.id, 'term_sheet')}
                          className="h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Move to Term Sheet
                        </button>
                      )}
                      {d.status === 'term_sheet' && (
                        <button
                          type="button"
                          disabled={updatingId === d.id}
                          onClick={() => {
                            setInvestedAmount('');
                            setAgreementFile(null);
                            setCloseModalDeal(d);
                          }}
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Close Deal
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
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
              Close Deal — {closeModalDeal.startups?.name || 'Startup'}
            </h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Invested Amount (USD) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={investedAmount}
                onChange={(e) => setInvestedAmount(e.target.value)}
                placeholder="50000"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Investment Agreement (PDF, max 10 MB) *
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
                <span>Confirm Close</span>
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
