'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, Loader2, Search } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

interface StartupRow {
  id: string;
  name: string;
  sector: string | null;
  stage: string | null;
  description?: string | null;
}

const MOCK_DISCOVER_STARTUPS: StartupRow[] = [
  {
    id: 'mock-eduspark',
    name: 'EduSpark',
    sector: 'EdTech',
    stage: 'MVP',
    description: 'AI-powered adaptive learning loops for middle-school mathematics.',
  },
  {
    id: 'mock-paynest',
    name: 'PayNest',
    sector: 'FinTech',
    stage: 'Seed',
    description: 'Automated B2B reconciliation and GST compliance for Indian SMEs.',
  },
  {
    id: 'mock-healiai',
    name: 'HealiAI',
    sector: 'HealthTech',
    stage: 'Pre-Seed',
    description: 'Clinical triage assistant reducing outpatient intake times by 40%.',
  },
];

export default function InvestorDiscoverPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [startups, setStartups] = useState<StartupRow[]>([]);
  const [interestedIds, setInterestedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const [startupsRes, dealsRes] = await Promise.all([
          supabase
            .from('startups')
            .select('id, name, sector, stage, description')
            .is('deleted_at', null)
            .order('created_at', { ascending: false }),
          supabase.from('investor_deals').select('startup_id').eq('investor_id', id),
        ]);

        if (!active) return;
        const rows = (startupsRes.data as StartupRow[]) || [];
        setStartups(rows.length > 0 ? rows : MOCK_DISCOVER_STARTUPS);
        setInterestedIds(new Set((dealsRes.data || []).map((d: any) => d.startup_id)));
      } catch {
        if (active) setStartups(MOCK_DISCOVER_STARTUPS);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const expressInterest = async (startupId: string) => {
    if (!id) return;
    setBusyId(startupId);
    try {
      const { error } = await supabase.from('investor_deals').upsert(
        {
          investor_id: id,
          startup_id: startupId,
          stage: 'Interested',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'investor_id,startup_id' }
      );
      if (!error) {
        setInterestedIds((prev) => new Set(prev).add(startupId));
        const { data: prof } = await supabase
          .from('investor_profiles')
          .select('startups_viewed_count')
          .eq('id', id)
          .maybeSingle();
        await supabase
          .from('investor_profiles')
          .update({ startups_viewed_count: (prof?.startups_viewed_count || 0) + 1 })
          .eq('id', id);
      }
    } finally {
      setBusyId(null);
    }
  };

  const sectors = ['All', ...Array.from(new Set(startups.map((s) => s.sector).filter(Boolean) as string[]))];
  const stages = ['All', ...Array.from(new Set(startups.map((s) => s.stage).filter(Boolean) as string[]))];

  const filtered = startups.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (s.name || '').toLowerCase().includes(q) ||
      (s.sector || '').toLowerCase().includes(q);
    const matchSector = sectorFilter === 'All' || s.sector === sectorFilter;
    const matchStage = stageFilter === 'All' || s.stage === stageFilter;
    return matchSearch && matchSector && matchStage;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Discover Startups</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Browse startups and express interest to add them to your deal pipeline.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search startups by name or sector..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
        >
          {sectors.map((sec) => (
            <option key={sec} value={sec}>
              Sector: {sec}
            </option>
          ))}
        </select>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
        >
          {stages.map((st) => (
            <option key={st} value={st}>
              Stage: {st}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
          No matching startups found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((s) => {
            const interested = interestedIds.has(s.id);
            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between gap-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{s.name || 'Unnamed Startup'}</h3>
                    {s.stage && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[11px] shrink-0">
                        {s.stage}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {s.sector || 'General'}
                  </p>
                  {s.description && (
                    <p className="text-slate-600 line-clamp-2">{s.description}</p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={interested || busyId === s.id}
                  onClick={() => expressInterest(s.id)}
                  className={`h-9 px-3.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    interested
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {busyId === s.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : interested ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : null}
                  <span>{interested ? 'Interested' : 'Express Interest'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
