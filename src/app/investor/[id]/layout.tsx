'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  Clock,
  Compass,
  Handshake,
  LayoutDashboard,
  Loader2,
  LogOut,
  Settings,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import Logo from '@/frontend/components/ui/Logo';

interface InvestorSummary {
  id: string;
  full_name: string | null;
  organization_name: string | null;
  status: string;
}

export default function InvestorLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const investorId = params?.id;

  const [checking, setChecking] = useState(true);
  const [investor, setInvestor] = useState<InvestorSummary | null>(null);

  useEffect(() => {
    let active = true;
    async function verifyOwner() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace('/login');
          return;
        }
        if (!investorId) {
          router.replace('/investor/onboarding');
          return;
        }

        const { data, error } = await supabase
          .from('investor_profiles')
          .select('id, user_id, full_name, organization_name, status')
          .eq('id', investorId)
          .maybeSingle();

        if (!active) return;
        if (error || !data || data.user_id !== session.user.id) {
          router.replace('/investor/onboarding');
          return;
        }

        setInvestor({
          id: data.id,
          full_name: data.full_name,
          organization_name: data.organization_name,
          status: data.status,
        });
      } finally {
        if (active) setChecking(false);
      }
    }
    verifyOwner();
    return () => {
      active = false;
    };
  }, [investorId, router]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!investor) return null;

  const navItems = [
    { label: 'Overview', href: `/investor/${investorId}/dashboard`, icon: LayoutDashboard },
    { label: 'Discover Startups', href: `/investor/${investorId}/discover`, icon: Compass },
    { label: 'My Portfolio', href: `/investor/${investorId}/portfolio`, icon: Briefcase },
    { label: 'Deal Management', href: `/investor/${investorId}/deals`, icon: Handshake },
    { label: 'Settings', href: `/investor/${investorId}/settings`, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar */}
      <aside className="w-60 bg-white border-r border-slate-200/80 flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-6">
          <div className="px-2 pt-1">
            <Logo size="md" href={`/investor/${investorId}/dashboard`} />
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          <div className="px-2">
            <p className="text-xs font-bold text-slate-900 truncate">
              {investor.full_name || 'Investor'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {investor.organization_name || 'Investor Portal'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {investor.status === 'pending' && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center gap-2 text-xs text-amber-800 font-medium">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Under review:</strong> Your investor application is currently pending admin
              approval. You can explore startups and manage your pipeline in the meantime.
            </span>
          </div>
        )}
        <main className="flex-1 p-6 sm:p-8 max-w-6xl w-full">{children}</main>
      </div>
    </div>
  );
}
