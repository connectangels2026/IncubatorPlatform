'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Briefcase, DollarSign, Eye, Handshake, Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

const MOCK_DASHBOARD_STATS = {
  totalInvested: 7500000,
  activeDeals: 3,
  portfolioCount: 2,
  startupsViewed: 14,
};

const MOCK_RECENT_ACTIVITY = [
  { id: 'mock-a1', title: 'PayNest', subtitle: 'Deal stage: Term Sheet', date: '12/18/2026', badge: 'Term Sheet' },
  { id: 'mock-a2', title: 'EduSpark', subtitle: 'Deal stage: In Talks', date: '12/15/2026', badge: 'In Talks' },
  { id: 'mock-a3', title: 'HealiAI', subtitle: 'Invested $3,500,000', date: '12/10/2026', badge: 'Closed' },
];

export default function InvestorDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalInvested: 0,
    activeDeals: 0,
    portfolioCount: 0,
    startupsViewed: 0,
  });
  const [recentActivity, setRecentActivity] = useState<
    { id: string; title: string; subtitle: string; date: string; badge: string }[]
  >([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const [profileRes, portfolioRes, dealsRes] = await Promise.all([
          supabase
            .from('investor_profiles')
            .select('startups_viewed_count')
            .eq('id', id)
            .maybeSingle(),
          supabase
            .from('investor_portfolio')
            .select('id, amount, invested_date, status, startups(name)')
            .eq('investor_id', id)
            .order('invested_date', { ascending: false }),
          supabase
            .from('investor_deals')
            .select('id, stage, updated_at, startups(name)')
            .eq('investor_id', id)
            .order('updated_at', { ascending: false }),
        ]);

        if (!active) return;

        const portfolio = portfolioRes.data || [];
        const deals = dealsRes.data || [];
        const totalInvested = portfolio.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const activeDeals = deals.filter((d) =>
          ['Interested', 'In Talks', 'Term Sheet'].includes(d.stage)
        ).length;

        if (portfolio.length === 0 && deals.length === 0) {
          setStats(MOCK_DASHBOARD_STATS);
          setRecentActivity(MOCK_RECENT_ACTIVITY);
          return;
        }

        setStats({
          totalInvested,
          activeDeals,
          portfolioCount: portfolio.length,
          startupsViewed: profileRes.data?.startups_viewed_count || 0,
        });

        const activity = [
          ...deals.slice(0, 5).map((d: any) => ({
            id: `deal-${d.id}`,
            title: d.startups?.name || 'Startup',
            subtitle: `Deal stage: ${d.stage}`,
            date: new Date(d.updated_at).toLocaleDateString(),
            badge: d.stage,
          })),
          ...portfolio.slice(0, 5).map((p: any) => ({
            id: `port-${p.id}`,
            title: p.startups?.name || 'Startup',
            subtitle: `Invested $${Number(p.amount || 0).toLocaleString()}`,
            date: new Date(p.invested_date).toLocaleDateString(),
            badge: p.status || 'Active',
          })),
        ].slice(0, 6);

        setRecentActivity(activity);
      } catch {
        if (active) {
          setStats(MOCK_DASHBOARD_STATS);
          setRecentActivity(MOCK_RECENT_ACTIVITY);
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
