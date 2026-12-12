'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '@/frontend/components/layouts/DashboardLayout';
import { useAuth } from '@/frontend/context/AuthContext';
import { supabase } from '@/backend/lib/supabase';

const SHARED_SECTION_OPTIONS = ['Overview', 'Team', 'Funding', 'Business', 'Documents'];

const STATUS_BADGES: Record<string, string> = {
  invited: 'bg-blue-50 text-blue-700 border-blue-200',
  viewing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  in_talks: 'bg-amber-50 text-amber-700 border-amber-200',
  term_sheet: 'bg-purple-50 text-purple-700 border-purple-200',
  closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function IncubatorInvestorsPage() {
  const { organization, user } = useAuth();
  const orgId =
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null);

  const [tab, setTab] = useState<'directory' | 'introductions'>('directory');
  const [loading, setLoading] = useState(true);
  const [investors, setInvestors] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [startups, setStartups] = useState<any[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [ticketFilter, setTicketFilter] = useState('All');

  // Introduce Modal
  const [introInvestor, setIntroInvestor] = useState<any>(null);
  const [selectedStartupId, setSelectedStartupId] = useState('');
  const [introMessage, setIntroMessage] = useState('');
  const [sharedSections, setSharedSections] = useState<string[]>(['Overview', 'Team']);
  const [ndaRequired, setNdaRequired] = useState(false);
  const [ndaFile, setNdaFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const invPromise = supabase
        .from('investor_profiles')
        .select('*')
        .order('created_at', { ascending: false });

      const startupsPromise = orgId
        ? supabase
            .from('startups')
            .select('id, name, sector, stage')
            .eq('organization_id', orgId)
            .is('deleted_at', null)
            .order('name', { ascending: true })
        : Promise.resolve({ data: [] as any[], error: null });

      const dealsPromise = orgId
        ? supabase
            .from('deals')
            .select(
              '*, investor_profiles(full_name, organization_name, investor_type), startups(id, name)'
            )
            .eq('incubator_id', orgId)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as any[], error: null });

      const [invRes, stRes, dealRes] = await Promise.all([
        invPromise,
        startupsPromise,
        dealsPromise,
      ]);

      if (invRes.error) {
        showToast(invRes.error.message, 'error');
      } else {
        setInvestors(invRes.data || []);
      }

      if (stRes.data) {
        setStartups(stRes.data);
        if (!selectedStartupId && stRes.data.length > 0) {
          setSelectedStartupId(stRes.data[0].id);
        }
      }

      if (dealRes.data) {
        setDeals(dealRes.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const openIntroModal = (inv: any) => {
    setIntroInvestor(inv);
    setSelectedStartupId(startups[0]?.id || '');
    setIntroMessage('');
    setSharedSections(['Overview', 'Team']);
    setNdaRequired(false);
    setNdaFile(null);
  };

  const toggleSection = (sec: string) => {
    setSharedSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  };

  const handleIntroduceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) {
      showToast('Organization ID not found', 'error');
      return;
    }
    if (!introInvestor || !selectedStartupId) {
      showToast('Please select a startup', 'error');
      return;
    }

    const duplicate = deals.find(
      (d) => d.investor_id === introInvestor.id && d.startup_id === selectedStartupId
    );
    if (duplicate) {
      showToast('This investor has already been introduced to this startup', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const { data: created, error: insertErr } = await supabase
        .from('deals')
        .insert({
          investor_id: introInvestor.id,
          startup_id: selectedStartupId,
          incubator_id: orgId,
          status: 'invited',
          message: introMessage.trim() || null,
          shared_sections: sharedSections,
          nda_required: ndaRequired,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('id')
        .single();

      if (insertErr) {
        if (insertErr.code === '23505') {
          showToast('This investor has already been introduced to this startup', 'error');
          return;
        }
        throw insertErr;
      }

      if (ndaRequired && ndaFile && created?.id) {
        const path = `${created.id}/nda.pdf`;
        const { error: upErr } = await supabase.storage
          .from('deal-docs')
          .upload(path, ndaFile, { upsert: true });
        if (!upErr) {
          await supabase
            .from('deals')
            .update({ nda_doc_url: path, updated_at: new Date().toISOString() })
            .eq('id', created.id);
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      fetch(`/api/v1/investor/deals?investor_id=${introInvestor.id}`, {
        method: 'DELETE',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      }).catch(() => {});

      showToast('Introduction sent to investor');
      setIntroInvestor(null);
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to send introduction', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelDeal = async (dealId: string) => {
    setCancellingId(dealId);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('deals')
        .update({ status: 'cancelled', updated_at: nowIso })
        .eq('id', dealId);
      if (error) throw error;

      setDeals((prev) =>
        prev.map((d) => (d.id === dealId ? { ...d, status: 'cancelled', updated_at: nowIso } : d))
      );
      showToast('Introduction cancelled');
    } catch (err: any) {
      showToast(err?.message || 'Failed to cancel introduction', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const allSectors = [
    'All',
    ...Array.from(
      new Set(investors.flatMap((i) => (Array.isArray(i.sectors) ? i.sectors : [])))
    ),
  ];
  const allStages = [
    'All',
    ...Array.from(
      new Set(investors.flatMap((i) => (Array.isArray(i.stages) ? i.stages : [])))
    ),
  ];
  const allTypes = [
    'All',
    ...Array.from(new Set(investors.map((i) => i.investor_type).filter(Boolean) as string[])),
  ];

  const filteredInvestors = investors.filter((inv) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (inv.full_name || '').toLowerCase().includes(q) ||
      (inv.organization_name || '').toLowerCase().includes(q);
    const matchSector =
      sectorFilter === 'All' || (Array.isArray(inv.sectors) && inv.sectors.includes(sectorFilter));
    const matchStage =
      stageFilter === 'All' || (Array.isArray(inv.stages) && inv.stages.includes(stageFilter));
    const matchType = typeFilter === 'All' || inv.investor_type === typeFilter;

    const minT = Number(inv.ticket_size_min || 0);
    const maxT = Number(inv.ticket_size_max || 0);
    const matchTicket =
      ticketFilter === 'All' ||
      (ticketFilter === 'under50k' && (maxT > 0 ? maxT <= 50000 : minT <= 50000)) ||
      (ticketFilter === '50k_250k' && maxT >= 50000 && minT <= 250000) ||
      (ticketFilter === '250k_plus' && (maxT >= 250000 || minT >= 250000));

    return matchSearch && matchSector && matchStage && matchType && matchTicket;
  });

  return (
    <DashboardLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Investors
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Browse the investor directory and manage startup introductions.
            </p>
          </div>
        </div>

        {/* 2 Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`px-4 py-2 rounded-xl font-semibold transition cursor-pointer ${
              tab === 'directory'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Directory ({investors.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('introductions')}
            className={`px-4 py-2 rounded-xl font-semibold transition cursor-pointer ${
              tab === 'introductions'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Introductions ({deals.length})
          </button>
        </div>

        {/* Tab 1: Directory */}
        {tab === 'directory' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-2.5 text-xs">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search investor name or organization..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
              >
                {allSectors.map((s) => (
                  <option key={s} value={s}>
                    Sector: {s}
                  </option>
                ))}
              </select>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
              >
                {allStages.map((st) => (
                  <option key={st} value={st}>
                    Stage: {st}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
              >
                {allTypes.map((t) => (
                  <option key={t} value={t}>
                    Type: {t}
                  </option>
                ))}
              </select>
              <select
                value={ticketFilter}
                onChange={(e) => setTicketFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <option value="All">Ticket: All</option>
                <option value="under50k">Ticket: &le; $50K</option>
                <option value="50k_250k">Ticket: $50K – $250K</option>
                <option value="250k_plus">Ticket: $250K+</option>
              </select>
            </div>

            {loading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              </div>
            ) : filteredInvestors.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
                No investors match your filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredInvestors.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between gap-4 text-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {inv.full_name || 'Investor'}
                          </h3>
                          <p className="text-slate-500 truncate">
                            {inv.organization_name || 'Independent'}
                          </p>
                        </div>
                        {inv.investor_type && (
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[11px] shrink-0">
                            {inv.investor_type}
                          </span>
                        )}
                      </div>

                      {Array.isArray(inv.sectors) && inv.sectors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {inv.sectors.slice(0, 4).map((s: string) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium text-[11px]"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">Stages</span>
                          <span className="font-semibold text-slate-700 truncate block">
                            {Array.isArray(inv.stages) && inv.stages.length > 0
                              ? inv.stages.join(', ')
                              : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Ticket Range</span>
                          <span className="font-semibold text-slate-700 tabular-nums">
                            {inv.ticket_size_min || inv.ticket_size_max
                              ? `$${Number(inv.ticket_size_min || 0).toLocaleString()}–$${Number(
                                  inv.ticket_size_max || 0
                                ).toLocaleString()}`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openIntroModal(inv)}
                      className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Introduce</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Introductions */}
        {tab === 'introductions' && (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden text-xs">
            {loading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              </div>
            ) : deals.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                No startup introductions yet. Use the Directory tab to introduce a startup.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Investor</th>
                    <th className="py-3 px-4">Startup</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Introduced</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deals.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">
                          {d.investor_profiles?.full_name || 'Investor'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {d.investor_profiles?.organization_name || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        {d.startups?.name || 'Startup'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] capitalize ${
                            STATUS_BADGES[d.status] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {d.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 tabular-nums">
                        {new Date(d.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {(d.status === 'invited' || d.status === 'viewing') && (
                          <button
                            type="button"
                            disabled={cancellingId === d.id}
                            onClick={() => handleCancelDeal(d.id)}
                            className="h-8 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Introduce Modal */}
        {introInvestor && (
          <div
            onClick={() => setIntroInvestor(null)}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleIntroduceSubmit}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Introduce Startup to {introInvestor.full_name || 'Investor'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {introInvestor.organization_name || introInvestor.investor_type}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIntroInvestor(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select Startup *
                </label>
                <select
                  required
                  value={selectedStartupId}
                  onChange={(e) => setSelectedStartupId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
                >
                  {startups.length === 0 ? (
                    <option value="">No startups in your incubator</option>
                  ) : (
                    startups.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} {st.sector ? `(${st.sector})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message</label>
                <textarea
                  rows={3}
                  value={introMessage}
                  onChange={(e) => setIntroMessage(e.target.value)}
                  placeholder="Share why this startup fits their thesis..."
                  className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Shared Sections
                </label>
                <div className="flex flex-wrap gap-2">
                  {SHARED_SECTION_OPTIONS.map((sec) => {
                    const checked = sharedSections.includes(sec);
                    return (
                      <label
                        key={sec}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer font-semibold inline-flex items-center gap-1.5 ${
                          checked
                            ? 'bg-blue-50 border-blue-300 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSection(sec)}
                          className="sr-only"
                        />
                        <span>{sec}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2.5 bg-slate-50/50">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    NDA / MOU Required
                  </span>
                  <input
                    type="checkbox"
                    checked={ndaRequired}
                    onChange={(e) => setNdaRequired(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                </label>

                {ndaRequired && (
                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-dashed border-slate-300 bg-white cursor-pointer">
                    <span className="truncate text-slate-600">
                      {ndaFile ? ndaFile.name : 'Optional: Upload NDA PDF'}
                    </span>
                    <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => setNdaFile(e.target.files?.[0] || null)}
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIntroInvestor(null)}
                  className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedStartupId}
                  className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send Introduction</span>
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
    </DashboardLayout>
  );
}
