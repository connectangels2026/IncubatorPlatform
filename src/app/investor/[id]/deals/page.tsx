'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const DEAL_STAGES = ['Interested', 'In Talks', 'Term Sheet', 'Closed', 'Rejected'] as const;

const STAGE_STYLES: Record<string, { pill: string; dot: string }> = {
  Interested: { pill: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100/70', dot: 'bg-sky-500' },
  'In Talks': { pill: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/70', dot: 'bg-amber-500' },
  'Term Sheet': { pill: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100/70', dot: 'bg-indigo-500' },
  Closed: { pill: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70', dot: 'bg-emerald-500' },
  Rejected: { pill: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/70', dot: 'bg-rose-500' },
};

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
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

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
    setOpenMenuId(null);
    setUpdatingId(dealId);
    try {
      if (dealId.startsWith('mock-')) {
        setDeals((prev) =>
          prev.map((d) =>
            d.id === dealId ? { ...d, stage, updated_at: new Date().toISOString() } : d
          )
        );
        return;
      }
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

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-visible text-xs">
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
                    <div className="relative inline-flex items-center gap-2">
                      {openMenuId === d.id && (
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setOpenMenuId(null)}
                        />
                      )}
                      <button
                        type="button"
                        disabled={updatingId === d.id}
                        onClick={() => setOpenMenuId(openMenuId === d.id ? null : d.id)}
                        className={`relative ${openMenuId === d.id ? 'z-50' : 'z-10'} h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                          STAGE_STYLES[d.stage]?.pill || 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            STAGE_STYLES[d.stage]?.dot || 'bg-slate-400'
                          }`}
                        />
                        <span>{d.stage}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                      </button>

                      {openMenuId === d.id && (
                        <div className="absolute left-0 top-10 z-50 w-44 rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 animate-in fade-in zoom-in-95 duration-100">
                          {DEAL_STAGES.map((st) => {
                            const active = d.stage === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => updateStage(d.id, st)}
                                className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                                  active ? 'bg-slate-50 text-slate-900 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      STAGE_STYLES[st]?.dot || 'bg-slate-400'
                                    }`}
                                  />
                                  <span>{st}</span>
                                </span>
                                {active && <Check className="w-3.5 h-3.5 text-blue-600" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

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
