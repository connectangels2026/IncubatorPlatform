'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, ShieldAlert, Eye } from 'lucide-react';
import SuperAdminSidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import StartupDashboard from '@/frontend/components/startup-dashboard/StartupDashboard';
import { useStartup } from '@/frontend/hooks/useStartup';

export default function SuperAdminStartupReadOnlyPage() {
  const params = useParams();
  const startupId = params?.id as string;

  const { startup, isLoading, error } = useStartup(startupId, {
    enabled: Boolean(startupId),
  });

  const startupName = startup?.startup_name || startup?.name || 'Startup';
  const notFound = Boolean(error || (!isLoading && !startup));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex overflow-hidden antialiased">
      <SuperAdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <SuperAdminTopHeader
          title={isLoading ? 'Loading Startup...' : notFound ? 'Startup Not Found' : startupName}
          subtitle="Super Admin cross-tenant inspection"
          actions={
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-indigo-50 text-[#28227A] border border-indigo-200/80 whitespace-nowrap">
                <Eye className="w-3 h-3" />
                <span>Read-Only View</span>
              </span>
              <Link
                href="/super-admin/applications?tab=startups"
                className="h-9 px-3.5 rounded-lg bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5 transition shadow-xs whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
                <span>Back to Startups</span>
              </Link>
            </div>
          }
        />

        <main className="flex-1 overflow-y-auto bg-[#F8FAFC]">
          {isLoading ? (
            <div className="min-h-[480px] w-full flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#28227A]" />
              <p className="text-xs font-medium text-slate-500">Loading startup dashboard...</p>
            </div>
          ) : notFound || !startup ? (
            <div className="min-h-[480px] w-full flex flex-col items-center justify-center px-4 py-16">
              <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Startup Not Found</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  This startup could not be loaded or no longer exists.
                </p>
                <Link
                  href="/super-admin/applications?tab=startups"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#28227A] hover:bg-[#1E1960] text-white font-medium text-xs transition shadow-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Startups</span>
                </Link>
              </div>
            </div>
          ) : (
            <StartupDashboard
              startupId={startupId}
              initialStartup={startup}
              readOnly={true}
              backUrl="/super-admin/applications?tab=startups"
            />
          )}
        </main>
      </div>
    </div>
  );
}
