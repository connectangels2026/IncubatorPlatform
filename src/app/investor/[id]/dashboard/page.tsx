'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Briefcase, DollarSign, Eye, Handshake, Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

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
        const { data: deals } = await supabase
          .from('deals')
          .select('id, status, invested_amount, viewed_at, updated_at, startups(name)')
          .eq('investor_id', id)
          .order('updated_at', { ascending: false });

        if (!active) return;

        const rows = deals || [];
        const closedDeals = rows.filter((d) => d.status === 'closed_confirmed');
        const totalInvested = closedDeals.reduce(
          (sum, d) => sum + Number(d.invested_amount || 0),
          0
        );
        const activeDeals = rows.filter((d) =>
          ['invited', 'viewing', 'accepted', 'in_talks', 'term_sheet', 'closed'].includes(d.status)
        ).length;
        const startupsViewed = rows.filter((d) => Boolean(d.viewed_at)).length;

        setStats({
          totalInvested,
          activeDeals,
          portfolioCount: closedDeals.length,
          startupsViewed,
        });

        setRecentActivity(
          rows.slice(0, 6).map((d: any) => ({
            id: d.id,
            title: d.startups?.name || 'Startup',
            subtitle:
              d.status === 'closed' && d.invested_amount
                ? `Closed • Invested $${Number(d.invested_amount).toLocaleString()}`
                : `Stage: ${String(d.status).replace('_', ' ')}`,
            date: new Date(d.updated_at).toLocaleDateString(),
            badge: String(d.status).replace('_', ' '),
          }))
        );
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
            No recent activity yet. Check Introduced Startups for new deals.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {recentActivity.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{item.title}</p>
                  <p className="text-slate-500 capitalize">{item.subtitle}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px] capitalize">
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
