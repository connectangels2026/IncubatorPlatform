'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { apiClient } from '@/services/apiClient';
import {
  Sparkles,
  Target,
  Globe,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Lock,
  ExternalLink,
  Loader2,
  TrendingUp,
  ShieldCheck,
  Layers,
  Lightbulb,
  AlertCircle,
  Search,
  MinusCircle,
  XCircle,
  Edit3,
  X,
  ClipboardCheck,
  ArrowRight,
} from 'lucide-react';
import type { CompetitiveAnalysisReport } from './types';

interface CompetitiveAnalysisTabProps {
  startup?: any;
  readOnly?: boolean;
  isProfileModalOpen?: boolean;
  onOpenProfile?: (section?: string) => void;
  onStartupUpdate?: (updated: any) => void;
}

interface MandatoryFieldSpec {
  key: string;
  label: string;
  section: 'basic' | 'overview' | 'business';
  getValue: (s: any) => string;
}

const MANDATORY_STARTUP_FIELDS: MandatoryFieldSpec[] = [
  {
    key: 'startup_name',
    label: 'Startup Name',
    section: 'basic',
    getValue: (s) => (s?.startup_name || s?.name || '').trim(),
  },
  {
    key: 'sector',
    label: 'Industry Sector',
    section: 'basic',
    getValue: (s) => (s?.sector || '').trim(),
  },
  {
    key: 'stage',
    label: 'Development Stage',
    section: 'basic',
    getValue: (s) => (s?.stage || '').trim(),
  },
  {
    key: 'description',
    label: 'Elevator Tagline / Overview',
    section: 'overview',
    getValue: (s) => (s?.description || s?.tagline || '').trim(),
  },
  {
    key: 'problem_statement',
    label: 'Problem Statement',
    section: 'overview',
    getValue: (s) => (s?.problem_statement || '').trim(),
  },
  {
    key: 'solution_description',
    label: 'Solution Description / Value Prop',
    section: 'overview',
    getValue: (s) => (s?.solution_description || '').trim(),
  },
  {
    key: 'target_market',
    label: 'Target Market & ICP',
    section: 'overview',
    getValue: (s) => (s?.target_market || '').trim(),
  },
  {
    key: 'business_model',
    label: 'Business Model',
    section: 'business',
    getValue: (s) => (s?.business_model || '').trim(),
  },
  {
    key: 'revenue_model',
    label: 'Revenue Model',
    section: 'business',
    getValue: (s) => (s?.revenue_model || '').trim(),
  },
];

const PROGRESS_STEPS = [
  'Reading verified startup profile, problem statement, solution & business model...',
  'Searching live current market data & active competitors...',
  'Synthesizing competitive matrix via Groq LLM & saving snapshot to Supabase...',
];

function formatDateTime(iso?: string, fallbackLabel?: string): string {
  if (!iso) {
    return (
      fallbackLabel ||
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    );
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallbackLabel || iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function getTypeBadgeClasses(type: string): string {
  const lower = (type || '').toLowerCase();
  if (lower.includes('direct')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (lower.includes('emerging')) {
    return 'bg-violet-50 text-violet-700 border-violet-200';
  }
  return 'bg-amber-50 text-amber-700 border-amber-200';
}

function renderMatrixStatusBadge(status: string, note?: string) {
  const lower = (status || '').toLowerCase();
  let badgeClass = 'bg-slate-100 text-slate-600 border-slate-200';
  let Icon = MinusCircle;
  let label = status || 'Unknown';

  if (lower === 'yes' || lower === 'full' || lower === 'strong') {
    badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    Icon = CheckCircle2;
    label = 'Yes';
  } else if (lower === 'partial' || lower === 'limited' || lower === 'planned') {
    badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
    Icon = MinusCircle;
    label = lower === 'planned' ? 'Planned' : 'Partial';
  } else if (lower === 'no' || lower === 'none' || lower === 'missing') {
    badgeClass = 'bg-rose-50 text-rose-600 border-rose-200';
    Icon = XCircle;
    label = 'No';
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}
      >
        <Icon className="w-3 h-3 shrink-0" />
        <span>{label}</span>
      </span>
      {note && <span className="text-[11px] text-slate-500 leading-snug">{note}</span>}
    </div>
  );
}

export const CompetitiveAnalysisTab: React.FC<CompetitiveAnalysisTabProps> = ({
  startup,
  readOnly = false,
  isProfileModalOpen = false,
  onOpenProfile,
}) => {
  const startupId = startup?.id;
  const [analysis, setAnalysis] = useState<CompetitiveAnalysisReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressIdx, setProgressIdx] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const autoOpenedPopupRef = useRef<boolean>(false);
  const pendingReturnFromEditRef = useRef<boolean>(false);
  const prevProfileModalOpenRef = useRef<boolean>(isProfileModalOpen);

  const fieldValidation = useMemo(() => {
    const results = MANDATORY_STARTUP_FIELDS.map((spec) => {
      const value = spec.getValue(startup);
      return {
        ...spec,
        value,
        isFilled: Boolean(value),
      };
    });
    const missing = results.filter((r) => !r.isFilled);
    return {
      results,
      missing,
      allMandatoryFilled: missing.length === 0,
      filledCount: results.length - missing.length,
      totalCount: results.length,
      firstMissingSection: missing[0]?.section || 'overview',
    };
  }, [startup]);

  const fetchStoredAnalysis = useCallback(async () => {
    if (!startupId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/startups/${startupId}/competitive-analysis`);
      if (res.data?.success && res.data?.data) {
        setAnalysis(res.data.data);
      } else {
        setAnalysis(null);
      }
    } catch (err: any) {
      console.error('Failed to fetch competitive analysis:', err);
      setError(err?.response?.data?.error || 'Unable to load saved competitive analysis.');
    } finally {
      setIsLoading(false);
    }
  }, [startupId]);

  useEffect(() => {
    fetchStoredAnalysis();
  }, [fetchStoredAnalysis]);

  // Open verification/preview popup automatically when user enters the tab without a saved analysis
  useEffect(() => {
    if (!isLoading && !analysis && !readOnly && !isGenerating && !autoOpenedPopupRef.current) {
      autoOpenedPopupRef.current = true;
      setIsConfirmModalOpen(true);
    }
  }, [isLoading, analysis, readOnly, isGenerating]);

  // Close modal with Escape key and lock body scroll while open
  useEffect(() => {
    if (!isConfirmModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsConfirmModalOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [isConfirmModalOpen]);

  useEffect(() => {
    if (!isGenerating) {
      setProgressIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setProgressIdx((prev) => (prev < PROGRESS_STEPS.length - 1 ? prev + 1 : prev));
    }, 2800);
    return () => clearInterval(timer);
  }, [isGenerating]);

  // Re-open verification popup automatically when user finishes editing profile modal and closes it
  useEffect(() => {
    const wasOpen = prevProfileModalOpenRef.current;
    prevProfileModalOpenRef.current = isProfileModalOpen;
    if (wasOpen && !isProfileModalOpen && pendingReturnFromEditRef.current && !analysis && !isGenerating) {
      pendingReturnFromEditRef.current = false;
      setIsConfirmModalOpen(true);
    }
  }, [isProfileModalOpen, analysis, isGenerating]);

  const handleGoToProfileEdit = (section?: string) => {
    pendingReturnFromEditRef.current = true;
    setIsConfirmModalOpen(false);
    const targetSection = section || fieldValidation.firstMissingSection || 'overview';
    onOpenProfile?.(targetSection);
  };

  const handleConfirmAndAnalyze = async () => {
    if (!startupId || isGenerating || readOnly || analysis || !fieldValidation.allMandatoryFilled) {
      return;
    }
    setIsConfirmModalOpen(false);
    setIsGenerating(true);
    setError(null);
    setProgressIdx(0);

    try {
      const res = await apiClient.post(`/startups/${startupId}/competitive-analysis`, {});
      if (res.data?.success && res.data?.data) {
        setAnalysis(res.data.data);
      } else {
        setError(res.data?.error || 'Could not generate competitive analysis.');
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Failed to run competitive analysis. Please try again.';
      setError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-slate-600">
          Checking saved competitive analysis...
        </p>
      </div>
    );
  }

  // Pre-Generation View + Verification Popup
  if (!analysis) {
    const startupName = startup?.startup_name || startup?.name || 'Your Startup';
    const allFilled = fieldValidation.allMandatoryFilled;

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#101638] via-[#1A2456] to-blue-700 px-6 py-7 text-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-semibold tracking-wide text-blue-100">
                  <Globe className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Live {new Date().getFullYear()} Market Intelligence • One-Time Report</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                  AI Competitive Landscape Analysis
                </h2>
                <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                  Analyze <span className="font-semibold text-white">{startupName}</span> against
                  real-time {new Date().getFullYear()} competitors using live market search and Groq
                  AI. Once confirmed and generated, the report is permanently saved to Supabase.
                </p>
              </div>

              {!readOnly ? (
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(true)}
                  disabled={isGenerating}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#101638] hover:bg-blue-50 font-bold text-sm shadow-lg transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed shrink-0"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Generating Analysis...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      <span>Run Competitive Analysis</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-xs font-medium text-blue-100 flex items-center gap-2 shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Awaiting founder generation</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 space-y-5">
            {/* Live Progress Indicator while Generating */}
            {isGenerating && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 space-y-3">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-blue-900">
                  <Search className="w-4 h-4 text-blue-600 animate-pulse" />
                  <span>Conducting live market research for {startupName}...</span>
                </div>
                <div className="space-y-2.5">
                  {PROGRESS_STEPS.map((step, i) => {
                    const isActive = i === progressIdx;
                    const isDone = i < progressIdx;
                    return (
                      <div key={step} className="flex items-center gap-2.5 text-xs sm:text-sm">
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : isActive ? (
                          <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                        )}
                        <span
                          className={
                            isActive
                              ? 'font-semibold text-blue-900'
                              : isDone
                              ? 'text-emerald-800'
                              : 'text-slate-400'
                          }
                        >
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* API / Runtime Error Notice */}
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-rose-800 space-y-1">
                  <p className="font-semibold">Unable to complete competitive analysis</p>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {/* Readiness Summary on Page Body */}
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                allFilled
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start gap-3">
                {allFilled ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p
                    className={`text-sm font-bold ${
                      allFilled ? 'text-emerald-900' : 'text-amber-900'
                    }`}
                  >
                    {allFilled
                      ? `All ${fieldValidation.totalCount} mandatory startup fields are filled and ready`
                      : `${fieldValidation.missing.length} mandatory startup field(s) missing`}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      allFilled ? 'text-emerald-700' : 'text-amber-800'
                    }`}
                  >
                    {allFilled
                      ? 'Click "Run Competitive Analysis" to preview your details and confirm.'
                      : 'Complete all mandatory fields in your Startup Profile before running competitive analysis.'}
                  </p>
                </div>
              </div>

              {!readOnly && !isGenerating && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleGoToProfileEdit()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    <span>Preview &amp; Confirm</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Filled Input Preview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {fieldValidation.results.map((field) => (
                <div
                  key={field.key}
                  className={`rounded-xl border p-3.5 ${
                    field.isFilled
                      ? 'border-slate-200 bg-slate-50/70'
                      : 'border-amber-200 bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {field.label}
                    </span>
                    {field.isFilled ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-800 line-clamp-2">
                    {field.isFilled ? field.value : 'Missing — required'}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                One-time report: once generated, it is stored in Supabase for future logins.
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                Current Date: {formatDateTime(undefined)}
              </span>
            </div>
          </div>
        </div>

        {/* POPUP MODAL: Mandatory Field Warning OR Filled Details Preview with Edit & Confirm */}
        {isConfirmModalOpen && !readOnly && (
          <div
            onClick={() => setIsConfirmModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            >
              {/* Modal Sticky Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/80 shrink-0">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      allFilled
                        ? 'bg-blue-600 text-white'
                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {allFilled ? (
                      <ClipboardCheck className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {allFilled
                        ? 'Confirm Startup Details for Competitive Analysis'
                        : 'Mandatory Startup Details Required'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {allFilled
                        ? `Preview the filled startup details below. Click Confirm to generate your one-time ${new Date().getFullYear()} market analysis, or Edit to update your profile first.`
                        : `Please complete all mandatory profile fields (${fieldValidation.filledCount}/${fieldValidation.totalCount} filled) before running competitive analysis.`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer shrink-0"
                  aria-label="Close popup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                {/* Warning Callout */}
                {!allFilled ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs sm:text-sm text-amber-900">
                      <p className="font-bold">Missing Mandatory Fields</p>
                      <p className="text-amber-800">
                        The following required fields must be filled in your Startup Profile before
                        confirming:{' '}
                        <span className="font-semibold">
                          {fieldValidation.missing.map((m) => m.label).join(', ')}
                        </span>
                        .
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
                    <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>One-Time Analysis Notice:</strong> Once you click{' '}
                      <strong>Confirm &amp; Start Analysis</strong>, the AI agent will research live
                      market competitors using these details and store the report permanently in
                      Supabase.
                    </span>
                  </div>
                )}

                {/* Preview List of All Startup Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {fieldValidation.results.map((field) => {
                    const isLong = [
                      'description',
                      'problem_statement',
                      'solution_description',
                      'target_market',
                    ].includes(field.key);
                    return (
                      <div
                        key={field.key}
                        className={`rounded-xl border p-3.5 ${
                          field.isFilled
                            ? 'border-slate-200 bg-slate-50/70'
                            : 'border-rose-200 bg-rose-50/60'
                        } ${isLong ? 'sm:col-span-2' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {field.label} <span className="text-rose-500">*</span>
                          </span>
                          {field.isFilled ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              Filled
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleGoToProfileEdit(field.section)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700 border border-rose-200 hover:bg-rose-200 transition cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Fill Now
                            </button>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-900 font-medium leading-relaxed whitespace-pre-wrap">
                          {field.isFilled ? (
                            field.value
                          ) : (
                            <span className="text-rose-600 italic font-normal">
                              Missing — click &quot;Edit Startup Details&quot; to complete this field
                            </span>
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Additional Context Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Website
                    </span>
                    <span className="text-xs font-medium text-slate-800 truncate block mt-0.5">
                      {startup?.website || '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Funding Raised
                    </span>
                    <span className="text-xs font-medium text-slate-800 block mt-0.5">
                      ${Number(startup?.funding_raised || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Monthly MRR
                    </span>
                    <span className="text-xs font-medium text-slate-800 block mt-0.5">
                      ${Number(startup?.mrr || startup?.monthly_revenue || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Customers / Team
                    </span>
                    <span className="text-xs font-medium text-slate-800 block mt-0.5">
                      {Number(startup?.customer_count || 0)} / {Number(startup?.team_size || 1)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Sticky Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleGoToProfileEdit()}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      allFilled
                        ? 'border border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                        : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{allFilled ? 'Edit Details' : 'Go to Profile & Edit'}</span>
                  </button>

                  {allFilled && (
                    <button
                      type="button"
                      onClick={handleConfirmAndAnalyze}
                      disabled={isGenerating}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Confirm &amp; Start Analysis</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Saved Report View
  const competitors = Array.isArray(analysis.competitors) ? analysis.competitors : [];
  const featureMatrix = Array.isArray(analysis.feature_matrix) ? analysis.feature_matrix : [];
  const competitorColumns = competitors.map((c) => c.name);
  const analysisDateText = formatDateTime(analysis.analyzed_at, analysis.analysis_date_label);

  return (
    <div className="space-y-6">
      {/* Top Banner & Metrics */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900">
                  Competitive Analysis — {analysis.startup_name}
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Lock className="w-3 h-3" />
                  <span>One-Time Saved Report</span>
                </span>
                {analysis.search_powered && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    <Globe className="w-3 h-3" />
                    <span>{analysis.market_year} Live Market Data</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Structured market benchmark generated from verified startup profile data &amp; live
                web research.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 shrink-0">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>Analyzed: {analysisDateText}</span>
          </div>
        </div>

        {/* Summary KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Competitive Edge Score
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-black text-[#1A2151]">
                {analysis.competitive_moat_score}
              </span>
              <span className="text-xs font-semibold text-slate-400">/ 100</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 mt-2.5 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500"
                style={{ width: `${analysis.competitive_moat_score}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Competitors Tracked
            </p>
            <p className="text-2xl font-black text-[#1A2151] mt-1.5">{competitors.length}</p>
            <p className="text-xs text-slate-500 mt-1">
              {competitors.filter((c) => (c.type || '').toLowerCase().includes('direct')).length}{' '}
              Direct •{' '}
              {competitors.filter((c) => !(c.type || '').toLowerCase().includes('direct')).length}{' '}
              Indirect / Emerging
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Market Sector
            </p>
            <p className="text-sm font-bold text-slate-900 mt-1.5">
              {analysis.market_landscape?.sector || startup?.sector || 'Technology'}
            </p>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
              {analysis.market_landscape?.market_size_or_growth}
            </p>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              White-Space Opportunity
            </p>
            <p className="text-xs font-medium text-slate-800 mt-1.5 leading-relaxed line-clamp-3">
              {analysis.market_landscape?.white_space_opportunity}
            </p>
          </div>
        </div>

        {/* Executive Summary */}
        <div className="rounded-xl bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
            <span>Executive Market Summary</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{analysis.executive_summary}</p>
        </div>
      </div>

      {/* TABLE 1: Competitor Comparison Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900">
              Competitor Landscape Matrix ({analysis.market_year})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Showing {competitors.length} key market players
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[980px]">
            <thead>
              <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4 w-[17%]">Competitor</th>
                <th className="py-3.5 px-4 w-[16%]">Offering &amp; Segment</th>
                <th className="py-3.5 px-4 w-[14%]">Stage &amp; Pricing</th>
                <th className="py-3.5 px-4 w-[18%]">Key Strengths</th>
                <th className="py-3.5 px-4 w-[17%]">Gaps / Weaknesses</th>
                <th className="py-3.5 px-4 w-[18%] bg-blue-50/70 text-blue-900">
                  {analysis.startup_name} Advantage
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {competitors.map((comp, idx) => (
                <tr
                  key={`${comp.name}-${idx}`}
                  className="hover:bg-slate-50/80 transition-colors align-top"
                >
                  <td className="py-4 px-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{comp.name}</span>
                        {comp.website && comp.website.startsWith('http') && (
                          <a
                            href={comp.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 inline-flex items-center"
                            title={comp.website}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getTypeBadgeClasses(
                          comp.type
                        )}`}
                      >
                        {comp.type}
                      </span>
                      <p className="text-[11px] text-slate-500">{comp.hq_or_region}</p>
                    </div>
                  </td>

                  <td className="py-4 px-4 space-y-1.5">
                    <p className="font-medium text-slate-800 leading-snug">{comp.core_offering}</p>
                    <p className="text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-600">Target:</span>{' '}
                      {comp.target_segment}
                    </p>
                  </td>

                  <td className="py-4 px-4 space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                      {comp.founded_or_stage}
                    </span>
                    <p className="text-[11px] text-slate-600">
                      <span className="font-semibold">Scale:</span> {comp.estimated_scale_or_funding}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      <span className="font-semibold">Model:</span> {comp.pricing_or_model}
                    </p>
                  </td>

                  <td className="py-4 px-4">
                    <ul className="space-y-1">
                      {(comp.strengths || []).map((st, sIdx) => (
                        <li key={sIdx} className="flex items-start gap-1.5 text-slate-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{st}</span>
                        </li>
                      ))}
                    </ul>
                  </td>

                  <td className="py-4 px-4">
                    <ul className="space-y-1">
                      {(comp.weaknesses || []).map((wk, wIdx) => (
                        <li key={wIdx} className="flex items-start gap-1.5 text-slate-700">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <span>{wk}</span>
                        </li>
                      ))}
                    </ul>
                  </td>

                  <td className="py-4 px-4 bg-blue-50/35">
                    <div className="flex items-start gap-1.5 text-slate-800 font-medium leading-relaxed">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{comp.our_advantage}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* TABLE 2: Capability & Feature Comparison Matrix */}
      {featureMatrix.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/60">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">
                Capability &amp; Feature Benchmark Table
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Capability / Dimension</th>
                  <th className="py-3 px-4 bg-blue-50 text-blue-900">
                    {analysis.startup_name} (You)
                  </th>
                  {competitorColumns.map((name) => (
                    <th key={name} className="py-3 px-4">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {featureMatrix.map((row, rIdx) => (
                  <tr key={`${row.dimension}-${rIdx}`} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.dimension}</td>
                    <td className="py-3.5 px-4 bg-blue-50/35">
                      {renderMatrixStatusBadge(row.startup_status, row.startup_note)}
                    </td>
                    {competitorColumns.map((compName) => {
                      const match = (row.competitor_assessments || []).find(
                        (ca) =>
                          ca.competitor_name.toLowerCase().trim() === compName.toLowerCase().trim()
                      );
                      return (
                        <td key={compName} className="py-3.5 px-4">
                          {match
                            ? renderMatrixStatusBadge(match.status, match.note)
                            : renderMatrixStatusBadge('Unknown')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Strategic Recommendations & Current Market Trends / Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
            <Lightbulb className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Strategic Recommendations to Win Market Share
            </h3>
          </div>
          <ul className="space-y-2.5">
            {(analysis.strategic_recommendations || []).map((rec, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{rec}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Current {analysis.market_year} Market Trends
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {(analysis.market_landscape?.key_trends || []).map((trend, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-100 text-xs font-medium"
                >
                  {trend}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-900">Key Competitive &amp; Market Risks</h3>
            </div>
            <ul className="space-y-1.5">
              {(analysis.market_risks || []).map((risk, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Live Web Sources */}
      {Array.isArray(analysis.sources) && analysis.sources.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-slate-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Live Market Sources &amp; References
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {analysis.sources.map((src, idx) => (
              <a
                key={`${src.url}-${idx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-xs text-slate-700 hover:text-blue-700 transition max-w-xs truncate"
                title={src.title}
              >
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span className="truncate">{src.title}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Current Analysis Date Footer */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
          <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            Competitive Analysis Date:{' '}
            <strong className="text-white">{analysisDateText}</strong>
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span>Market Baseline: {analysis.market_year}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
            <Lock className="w-3 h-3" />
            Stored Permanently
          </span>
        </div>
      </div>
    </div>
  );
};
