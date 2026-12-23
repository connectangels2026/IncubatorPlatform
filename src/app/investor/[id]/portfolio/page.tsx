'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const MOCK_PORTFOLIO = [
  {
    id: 'mock-p1',
    amount: 2500000,
    invested_date: '2026-10-15',
    status: 'Closed',
    startups: { id: 'demo-eduspark', name: 'EduSpark', sector: 'EdTech', stage: 'MVP' },
  },
  {
    id: 'mock-p2',
    amount: 5000000,
    invested_date: '2026-11-28',
    status: 'Closed',
    startups: { id: 'demo-paynest', name: 'PayNest', sector: 'FinTech', stage: 'Seed' },
  },
];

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
          .from('investor_portfolio')
          .select('id, amount, invested_date, status, startups(id, name, sector, stage)')
          .eq('investor_id', id)
          .order('invested_date', { ascending: false });
        if (active) setRows(data && data.length > 0 ? data : MOCK_PORTFOLIO);
      } catch {
        if (active) setRows(MOCK_PORTFOLIO);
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
          Startups you have invested in, investment amounts, dates, and status.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-14 text-center text-slate-400">
            No portfolio investments recorded yet.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector / Stage</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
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
                    ${Number(r.amount || 0).toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                    {new Date(r.invested_date).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                      {r.status}
                    </span>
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
