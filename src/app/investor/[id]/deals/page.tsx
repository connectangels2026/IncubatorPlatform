'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const DEAL_STAGES = ['Interested', 'In Talks', 'Term Sheet', 'Closed', 'Rejected'] as const;

const MOCK_DEALS = [
  {
    id: 'mock-d1',
    stage: 'In Talks',
    amount: 2500000,
    updated_at: '2026-12-15T10:00:00Z',
    startups: { id: 'demo-eduspark', name: 'EduSpark', sector: 'EdTech', stage: 'MVP' },
  },
  {
    id: 'mock-d2',
    stage: 'Term Sheet',
    amount: 5000000,
    updated_at: '2026-12-18T14:30:00Z',
    startups: { id: 'demo-paynest', name: 'PayNest', sector: 'FinTech', stage: 'Seed' },
  },
  {
    id: 'mock-d3',
    stage: 'Closed',
    amount: 3500000,
    updated_at: '2026-12-10T09:15:00Z',
    startups: { id: 'demo-healiai', name: 'HealiAI', sector: 'HealthTech', stage: 'Pre-Seed' },
  },
];

export default function InvestorDealsPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<any[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const { data } = await supabase
          .from('investor_deals')
          .select('id, stage, amount, updated_at, startups(id, name, sector, stage)')
          .eq('investor_id', id)
          .order('updated_at', { ascending: false });
        if (active) setDeals(data && data.length > 0 ? data : MOCK_DEALS);
      } catch {
        if (active) setDeals(MOCK_DEALS);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const updateStage = async (dealId: string, stage: string) => {
    setUpdatingId(dealId);
    try {
      const { error } = await supabase
        .from('investor_deals')
        .update({ stage, updated_at: new Date().toISOString() })
        .eq('id', dealId)
        .eq('investor_id', id);
      if (!error) {
        setDeals((prev) =>
          prev.map((d) =>
            d.id === dealId ? { ...d, stage, updated_at: new Date().toISOString() } : d
          )
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Deal Management</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Track and update startup deals across your investment pipeline.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          </div>
        ) : deals.length === 0 ? (
          <div className="py-14 text-center text-slate-400">
            No deals yet. Express interest in startups from Discover Startups.
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Startup</th>
                <th className="py-3 px-4">Sector / Stage</th>
                <th className="py-3 px-4">Updated</th>
                <th className="py-3 px-4">Deal Stage</th>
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
                  <td className="py-3.5 px-4 text-slate-500 tabular-nums">
                    {new Date(d.updated_at).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="inline-flex items-center gap-2">
                      <select
                        value={d.stage}
                        disabled={updatingId === d.id}
                        onChange={(e) => updateStage(d.id, e.target.value)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        {DEAL_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      {updatingId === d.id && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      )}
                    </div>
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
