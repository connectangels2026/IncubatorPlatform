'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  Briefcase,
  DollarSign,
  ExternalLink,
  Eye,
  FileCheck,
  Handshake,
  Loader2,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

interface PartnerLink {
  id: string;
  name: string;
  mou_signed: boolean;
  mou_status: 'pending' | 'signed';
  mou_file_name?: string | null;
  mou_signed_url?: string | null;
  linked_startups?: Array<{
    id: string;
    name: string;
    sector?: string | null;
    stage?: string | null;
    status?: string | null;
    tagline?: string | null;
    website?: string | null;
  }>;
}

export default function InvestorDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({
    totalInvested: 0,
    activeDeals: 0,
    portfolioCount: 0,
    startupsViewed: 0,
  });
  const [recentActivity, setRecentActivity] = useState<
    { id: string; title: string; subtitle: string; date: string; badge: string }[]
  >([]);
  const [partnerLinks, setPartnerLinks] = useState<PartnerLink[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const [profileRes, portfolioRes, dealsRes, linksRes] = await Promise.all([
          supabase
            .from('investor_profiles')
            .select('startups_viewed_count')
            .eq('id', id)
            .maybeSingle(),
          supabase
            .from('investor_portfolio')
            .select('id, amount, invested_date, status, startups(startup_name)')
            .eq('investor_id', id)
            .order('invested_date', { ascending: false }),
          supabase
            .from('investor_deals')
            .select('id, stage, updated_at, startups(startup_name)')
            .eq('investor_id', id)
            .order('updated_at', { ascending: false }),
          session?.access_token
            ? fetch('/api/v1/collaborators?scope=investor', {
                headers: { Authorization: `Bearer ${session.access_token}` },
                cache: 'no-store',
              })
                .then((r) => (r.ok ? r.json() : { data: [] }))
                .catch(() => ({ data: [] }))
            : Promise.resolve({ data: [] }),
        ]);

        if (!active) return;
        if (profileRes.error) throw profileRes.error;
        if (portfolioRes.error) throw portfolioRes.error;
        if (dealsRes.error) throw dealsRes.error;

        const portfolio = portfolioRes.data || [];
        const deals = dealsRes.data || [];
        const totalInvested = portfolio.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const activeDeals = deals.filter((d) =>
          ['Interested', 'In Talks', 'Term Sheet'].includes(d.stage)
        ).length;

        setStats({
          totalInvested,
          activeDeals,
          portfolioCount: portfolio.length,
          startupsViewed: profileRes.data?.startups_viewed_count || 0,
        });

        const activity = [
          ...deals.slice(0, 5).map((d: any) => ({
            id: `deal-${d.id}`,
            title: d.startups?.startup_name || 'Startup',
            subtitle: `Deal stage: ${d.stage}`,
            date: new Date(d.updated_at).toLocaleDateString(),
            badge: d.stage,
          })),
          ...portfolio.slice(0, 5).map((p: any) => ({
            id: `port-${p.id}`,
            title: p.startups?.startup_name || 'Startup',
            subtitle: `Invested $${Number(p.amount || 0).toLocaleString()}`,
            date: new Date(p.invested_date).toLocaleDateString(),
            badge: p.status || 'Active',
          })),
        ].slice(0, 6);

        setRecentActivity(activity);
        setPartnerLinks(Array.isArray(linksRes?.data) ? linksRes.data : []);
      } catch (err: any) {
        if (active) {
          setError(err?.message || 'Failed to load investor dashboard');
          setStats({ totalInvested: 0, activeDeals: 0, portfolioCount: 0, startupsViewed: 0 });
          setRecentActivity([]);
          setPartnerLinks([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
      </div>
    );
  }

  const cards = [
    {
      label: 'Total Invested',
      value: `$${stats.totalInvested.toLocaleString()}`,
      icon: DollarSign,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Active Deals',
      value: stats.activeDeals,
      icon: Handshake,
      tone: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Portfolio Count',
      value: stats.portfolioCount,
      icon: Briefcase,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Startups Viewed',
      value: stats.startupsViewed,
      icon: Eye,
      tone: 'bg-cyan-50 text-cyan-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Overview</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Track your investments, active deal flow, and portfolio activity.
        </p>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{c.label}</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {c.value}
                </p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Partner Startups & MoU (read-only shared details from incubator) */}
      {partnerLinks.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Linked Startups &amp; MoU</h2>
          <div className="space-y-4">
            {partnerLinks.map((pl) => (
              <div key={pl.id} className="space-y-3 border border-slate-200/80 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{pl.name}</span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                        pl.mou_signed
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      <FileCheck className="w-3 h-3" />
                      MoU: {pl.mou_signed ? 'Signed' : 'Pending'}
                    </span>
                    {pl.mou_signed_url && (
                      <a
                        href={pl.mou_signed_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium text-[11px]"
                      >
                        <span>{pl.mou_file_name || 'View MoU'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {!pl.linked_startups || pl.linked_startups.length === 0 ? (
                  <p className="text-xs text-slate-400">No startups linked yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pl.linked_startups.map((st) => (
                      <div key={st.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 truncate">{st.name}</p>
                          {st.stage && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                              {st.stage}
                            </span>
                          )}
                        </div>
                        {st.sector && <p className="text-[11px] text-slate-500">{st.sector}</p>}
                        {st.tagline && <p className="text-[11px] text-slate-600 line-clamp-2">{st.tagline}</p>}
                        {st.website && (
                          <a
                            href={st.website.startsWith('http') ? st.website : `https://${st.website}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline pt-0.5"
                          >
                            <span>Website</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
        {recentActivity.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No recent activity yet. Explore startups in Discover Startups to express interest.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {recentActivity.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{item.title}</p>
                  <p className="text-slate-500">{item.subtitle}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                    {item.badge}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1 tabular-nums">{item.date}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
