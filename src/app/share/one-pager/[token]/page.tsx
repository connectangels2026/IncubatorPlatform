'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Download, FileText, Loader2, ShieldAlert } from 'lucide-react';
import StartupLogo from '@/frontend/components/ui/StartupLogo';
import {
  OnePagerStartupData,
  OnePagerSurveyData,
  downloadInvestorOnePagerPdf,
  formatOnePagerDate,
  formatTractionText,
} from '@/frontend/components/incubator/onePagerPdf';

export default function PublicSharedOnePagerPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [startup, setStartup] = useState<OnePagerStartupData | null>(null);
  const [survey, setSurvey] = useState<OnePagerSurveyData | null>(null);

  useEffect(() => {
    if (!token) {
      setUnavailable(true);
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/v1/public/one-pager/${encodeURIComponent(token)}`);
        if (!res.ok) {
          if (active) setUnavailable(true);
          return;
        }
        const json = await res.json();
        if (!json?.success || !json?.data?.startup) {
          if (active) setUnavailable(true);
          return;
        }
        if (active) {
          setStartup(json.data.startup);
          setSurvey(json.data.latest_survey || null);
        }
      } catch {
        if (active) setUnavailable(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading one-pager...</span>
        </div>
      </div>
    );
  }

  if (unavailable || !startup) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h1 className="text-base font-semibold text-slate-900">Link unavailable</h1>
          <p className="text-xs text-slate-500">
            This shared one-pager link has expired, been revoked, or does not exist.
          </p>
        </div>
      </div>
    );
  }

  const name = startup.startup_name || startup.name || 'Startup';
  const effectiveDate = startup.one_pager_updated_at || startup.updated_at || startup.created_at;

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <StartupLogo
              logoUrl={startup.logo_url}
              name={name}
              logoColor={startup.logo_color}
              initials={startup.initials}
              className="w-12 h-12"
            />
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 truncate">{name}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {startup.tagline || 'Investor One-Pager'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                {startup.sector || 'General'} • {startup.stage || 'Idea'} • Updated {formatOnePagerDate(effectiveDate)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => downloadInvestorOnePagerPdf(startup, survey)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-500 block text-[11px]">Funding Ask</span>
            <span className="font-semibold text-slate-900">
              {startup.funding_ask ? `$${Number(startup.funding_ask).toLocaleString()}` : 'Not specified'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-500 block text-[11px]">Funding Raised</span>
            <span className="font-semibold text-slate-900">
              ${Number(startup.funding_raised || 0).toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-slate-500 block text-[11px]">Team</span>
            <span className="font-semibold text-slate-900">
              {startup.founder_name || 'Founder'} ({survey?.team_size || startup.team_size || 1})
            </span>
          </div>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <h2 className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Problem</span>
            </h2>
            <p className="text-slate-600 leading-relaxed bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
              {startup.problem_statement || startup.description || 'Not provided.'}
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-slate-900 mb-1">Solution</h2>
            <p className="text-slate-600 leading-relaxed bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
              {startup.solution_description || 'Not provided.'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <h2 className="font-semibold text-slate-900 mb-1">Market Size</h2>
              <p className="text-slate-600">{startup.target_market || 'Not provided.'}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <h2 className="font-semibold text-slate-900 mb-1">Business Model</h2>
              <p className="text-slate-600">{startup.business_model || 'Not provided.'}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <h2 className="font-semibold text-slate-900 mb-1">Traction (Latest Survey)</h2>
              <p className="text-slate-600">{formatTractionText(survey)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <h2 className="font-semibold text-slate-900 mb-1">Contact</h2>
              <p className="text-slate-600 truncate">
                {startup.contact_email || startup.founder_email || '—'}
                {startup.website ? ` • ${startup.website}` : ''}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
