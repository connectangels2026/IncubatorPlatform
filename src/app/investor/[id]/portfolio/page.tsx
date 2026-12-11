'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ExternalLink, Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

export default function InvestorPortfolioPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const { data } = await supabase
          .from('deals')
          .select('id, invested_amount, agreement_url, accepted_at, updated_at, status, startups(id, name, sector, stage)')
          .eq('investor_id', id)
          .eq('status', 'closed')
          .order('updated_at', { ascending: false });
        if (active) setRows(data || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">My Portfolio</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Closed deals and invested amounts.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-14 text-center text-slate-400">
            No closed deals in your portfolio yet.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector / Stage</th>
                <th className="py-3 px-4">Invested Amount</th>
                <th className="py-3 px-4">Closed Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Agreement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {r.startups?.name || 'Startup'}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {r.startups?.sector || '—'} • {r.startups?.stage || '—'}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">
                    ${Number(r.invested_amount || 0).toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                    {new Date(r.updated_at || r.accepted_at).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                      Closed
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {r.agreement_url ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const { data } = await supabase.storage
                            .from('deal-docs')
                            .createSignedUrl(r.agreement_url, 3600);
                          if (data?.signedUrl) {
                            window.open(data.signedUrl, '_blank', 'noreferrer');
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View agreement</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
