'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Briefcase, DollarSign, Download, Loader2, TrendingUp, X } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import StartupDashboard from '@/frontend/components/startup-dashboard/StartupDashboard';

export default function InvestorPortfolioPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [viewDeal, setViewDeal] = useState<any>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        if (active) setLoading(false);
        return;
      }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const cacheRes = await fetch(`/api/v1/investor/deals?investor_id=${id}&scope=portfolio`, {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          signal: controller.signal,
        })
          .catch(() => null)
          .finally(() => clearTimeout(timer));

        if (cacheRes?.ok) {
          const json = await cacheRes.json().catch(() => null);
          if (active && json?.success && Array.isArray(json.data)) {
            setRows(json.data);
            return;
          }
        }
        const { data, error } = await supabase
          .from('deals')
          .select(
            'id, startup_id, amount, invested_amount, equity_percent, closed_at, agreement_url, shared_sections, updated_at, status, startups(*)'
          )
          .eq('investor_id', id)
          .eq('status', 'closed_confirmed')
          .order('closed_at', { ascending: false, nullsFirst: false });
        if (active) setRows(error || !data ? [] : data);
      } catch {
        if (active) setRows([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const totalInvested = rows.reduce(
    (sum, r) => sum + Number(r.amount ?? r.invested_amount ?? 0),
    0
  );
  const activeStartups = rows.length;
  const avgTicket = activeStartups > 0 ? Math.round(totalInvested / activeStartups) : 0;

  const openAgreement = async (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    const { data } = await supabase.storage.from('deal-docs').createSignedUrl(path, 3600);
    if (data?.signedUrl) {
      window.open(data.signedUrl, '_blank', 'noreferrer');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">My Portfolio</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Confirmed closed investments and signed agreements.
        </p>
      </div>

      {/* Top Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Invested</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              ${totalInvested.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Startups</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {activeStartups}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Avg Ticket</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              ${avgTicket.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Portfolio Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-14 text-center text-slate-400">No closed deals yet</div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Equity %</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Agreement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const amt = Number(r.amount ?? r.invested_amount ?? 0);
                const dateVal = r.closed_at || r.updated_at;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setViewDeal(r)}
                    className="hover:bg-slate-50/70 cursor-pointer transition"
                  >
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {r.startups?.name || r.startups?.startup_name || 'Startup'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {r.startups?.sector || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">
                      ${amt.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700 tabular-nums">
                      {r.equity_percent ? `${r.equity_percent}%` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                      {dateVal ? new Date(dateVal).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {r.agreement_url ? (
                        <button
                          type="button"
                          onClick={(e) => openAgreement(e, r.agreement_url)}
                          className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Agreement</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Read-Only Startup Dashboard Modal */}
      {viewDeal && (
        <div
          onClick={() => setViewDeal(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <span className="text-xs font-bold text-slate-700">
                {viewDeal.startups?.name || viewDeal.startups?.startup_name || 'Startup'}
              </span>
              <button
                type="button"
                onClick={() => setViewDeal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <StartupDashboard
                startupId={viewDeal.startup_id}
                initialStartup={viewDeal.startups}
                readOnly={true}
                allowedSections={viewDeal.shared_sections}
                onClose={() => setViewDeal(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
