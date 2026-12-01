'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiClient } from '@/services/apiClient';
import { Modal } from '@/frontend/components/ui/Modal';
import { FUNDING_COMPLIANCE_THRESHOLD, getMissingFundingCompliance } from '@/shared/compliance';
import {
  ClipboardList,
  Plus,
  Edit3,
  Lock,
  CheckCircle2,
  Clock,
  Loader2,
  TrendingUp,
  Users,
  DollarSign,
  Briefcase,
} from 'lucide-react';

export interface StartupSurvey {
  id: string;
  startup_id: string;
  survey_no: number;
  status: 'pending' | 'submitted' | string;
  revenue: number;
  funding_raised: number;
  customers: number;
  team_size: number;
  jobs_created: number;
  milestones?: string | null;
  challenges?: string | null;
  support_needed?: string | null;
  is_locked: boolean;
  submitted_at?: string | null;
  created_at: string;
}

interface SurveysTabProps {
  readOnly?: boolean;
  hasBusinessPlan?: boolean;
  complianceProfile?: {
    business_plan_url?: string | null;
    legally_registered?: boolean | null;
    registration_type?: string | null;
    registration_certificate_url?: string | null;
  };
}

function formatCurrency(val: number) {
  const num = Number(val) || 0;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toLocaleString()}`;
}

function formatDate(raw?: string | null) {
  if (!raw) return 'Not submitted';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export const SurveysTab: React.FC<SurveysTabProps> = ({ readOnly = false, hasBusinessPlan = false, complianceProfile }) => {
  const [surveys, setSurveys] = useState<StartupSurvey[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddingNext, setIsAddingNext] = useState(false);

  // Modal Form state
  const [editingSurvey, setEditingSurvey] = useState<StartupSurvey | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    revenue: '',
    funding_raised: '',
    customers: '',
    team_size: '',
    jobs_created: '',
    milestones: '',
    challenges: '',
    support_needed: '',
  });

  const fetchSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/startup/surveys');
      setSurveys(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error('Failed to load startup surveys:', err);
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSurveys();
  }, [fetchSurveys]);

  const handleAddNextSurvey = async () => {
    if (isAddingNext || readOnly) return;
    setIsAddingNext(true);
    try {
      const res = await apiClient.post('/startup/surveys', {});
      if (res.data?.data) {
        setSurveys((prev) => [...prev, res.data.data]);
      } else {
        fetchSurveys();
      }
    } catch (err) {
      console.error('Failed to add next survey:', err);
    } finally {
      setIsAddingNext(false);
    }
  };

  const openModalForSurvey = (survey: StartupSurvey) => {
    if (survey.is_locked || readOnly) return;
    setEditingSurvey(survey);
    setFormError(null);
    setForm({
      revenue: String(survey.revenue ?? 0),
      funding_raised: String(survey.funding_raised ?? 0),
      customers: String(survey.customers ?? 0),
      team_size: String(survey.team_size ?? 0),
      jobs_created: String(survey.jobs_created ?? 0),
      milestones: survey.milestones || '',
      challenges: survey.challenges || '',
      support_needed: survey.support_needed || '',
    });
  };

  const handleSaveSurvey = async (targetStatus: 'pending' | 'submitted') => {
    if (!editingSurvey || isSaving) return;
    if (targetStatus === 'submitted' && (Number(form.funding_raised) || 0) >= FUNDING_COMPLIANCE_THRESHOLD) {
      const missing = complianceProfile
        ? getMissingFundingCompliance({ ...complianceProfile, funding_raised: form.funding_raised })
        : !hasBusinessPlan
          ? ['Business plan document upload']
          : [];
      if (missing.length > 0) {
        setFormError(`Business plan and legal registration required for funding above ₹30 lakh. Missing: ${missing.join(', ')}`);
        return;
      }
    }
    setIsSaving(true);
    setFormError(null);
    try {
      const res = await apiClient.patch('/startup/surveys', {
        id: editingSurvey.id,
        status: targetStatus,
        revenue: Number(form.revenue) || 0,
        funding_raised: Number(form.funding_raised) || 0,
        customers: Number(form.customers) || 0,
        team_size: Number(form.team_size) || 0,
        jobs_created: Number(form.jobs_created) || 0,
        milestones: form.milestones.trim() || null,
        challenges: form.challenges.trim() || null,
        support_needed: form.support_needed.trim() || null,
      });
      if (res.data?.data) {
        setSurveys((prev) =>
          prev.map((s) => (s.id === editingSurvey.id ? res.data.data : s))
        );
      }
      setEditingSurvey(null);
    } catch (err: any) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save survey');
    } finally {
      setIsSaving(false);
    }
  };

  // Inline SVG line chart coordinates for Revenue & Funding across surveys
  const chartData = useMemo(() => {
    if (surveys.length === 0) return null;
    const width = 640;
    const height = 160;
    const padX = 38;
    const padY = 20;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const maxVal = Math.max(
      1,
      ...surveys.map((s) => Math.max(Number(s.revenue) || 0, Number(s.funding_raised) || 0))
    );

    const getX = (idx: number) =>
      surveys.length === 1 ? padX + usableW / 2 : padX + (idx / (surveys.length - 1)) * usableW;
    const getY = (val: number) => padY + usableH - ((Number(val) || 0) / maxVal) * usableH;

    const revPoints = surveys.map((s, i) => `${getX(i)},${getY(s.revenue)}`).join(' ');
    const fundPoints = surveys.map((s, i) => `${getX(i)},${getY(s.funding_raised)}`).join(' ');

    return { width, height, padX, padY, usableH, maxVal, getX, getY, revPoints, fundPoints };
  }, [surveys]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Growth Surveys</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track periodic revenue, fundraising, team growth, and milestone updates.
          </p>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={handleAddNextSurvey}
            disabled={isAddingNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {isAddingNext ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Add next survey</span>
          </button>
        )}
      </div>

      {/* Revenue & Funding Line Chart */}
      {chartData && surveys.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">Revenue &amp; Funding Trend</h3>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Funding Raised
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              className="w-full min-w-[420px] h-44"
            >
              {/* Horizontal grid lines */}
              {[0, 0.5, 1].map((ratio) => {
                const y = chartData.padY + chartData.usableH * ratio;
                const val = Math.round(chartData.maxVal * (1 - ratio));
                return (
                  <g key={ratio}>
                    <line
                      x1={chartData.padX}
                      y1={y}
                      x2={chartData.width - chartData.padX}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text x={4} y={y + 3} fontSize="9" fill="#94a3b8">
                      {formatCurrency(val)}
                    </text>
                  </g>
                );
              })}

              {/* Funding line */}
              {surveys.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartData.fundPoints}
                />
              )}

              {/* Revenue line */}
              {surveys.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartData.revPoints}
                />
              )}

              {/* Data points & X labels */}
              {surveys.map((s, idx) => {
                const cx = chartData.getX(idx);
                const cyRev = chartData.getY(s.revenue);
                const cyFund = chartData.getY(s.funding_raised);
                return (
                  <g key={s.id}>
                    <circle cx={cx} cy={cyFund} r="4" fill="#10b981" stroke="#fff" strokeWidth="1.5" />
                    <circle cx={cx} cy={cyRev} r="4" fill="#2563eb" stroke="#fff" strokeWidth="1.5" />
                    <text
                      x={cx}
                      y={chartData.height - 4}
                      fontSize="9.5"
                      textAnchor="middle"
                      fill="#64748b"
                    >
                      S{s.survey_no}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Surveys List / Empty State */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
          <span>Loading surveys...</span>
        </div>
      ) : surveys.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <ClipboardList className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800">No surveys yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Create your first periodic survey to record revenue, fundraising, and team milestones.
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddNextSurvey}
              disabled={isAddingNext}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add next survey</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {surveys.map((survey) => {
            const isLocked = Boolean(survey.is_locked);
            const isSubmitted = (survey.status || '').toLowerCase() === 'submitted';

            const badgeClass = isLocked
              ? 'bg-slate-100 text-slate-600 border-slate-200'
              : isSubmitted
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200';

            const badgeLabel = isLocked ? 'Locked' : isSubmitted ? 'Submitted' : 'Due';

            return (
              <div
                key={survey.id}
                className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Survey {survey.survey_no}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isSubmitted
                          ? `Submitted: ${formatDate(survey.submitted_at)}`
                          : `Created: ${formatDate(survey.created_at)}`}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}
                    >
                      {isLocked ? (
                        <Lock className="w-3 h-3" />
                      ) : isSubmitted ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{badgeLabel}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="bg-slate-50/80 rounded-lg p-2.5">
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-blue-600" />
                        Revenue
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {formatCurrency(survey.revenue)}
                      </span>
                    </div>
                    <div className="bg-slate-50/80 rounded-lg p-2.5">
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-emerald-600" />
                        Funding Raised
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {formatCurrency(survey.funding_raised)}
                      </span>
                    </div>
                    <div className="bg-slate-50/80 rounded-lg p-2.5">
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-500" />
                        Customers / Team
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {survey.customers || 0} / {survey.team_size || 0}
                      </span>
                    </div>
                    <div className="bg-slate-50/80 rounded-lg p-2.5">
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-slate-500" />
                        Jobs Created
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {survey.jobs_created || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {!readOnly && (
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => openModalForSurvey(survey)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition ${isLocked
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : isSubmitted
                            ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                            : 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                        }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </>
                      ) : isSubmitted ? (
                        <>
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Fill survey</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fill / Edit Survey Modal */}
      <Modal
        isOpen={Boolean(editingSurvey)}
        onClose={() => !isSaving && setEditingSurvey(null)}
        title={editingSurvey ? `Survey ${editingSurvey.survey_no}` : 'Survey'}
        maxWidth="lg"
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Revenue ($)</label>
              <input
                type="number"
                min="0"
                value={form.revenue}
                onChange={(e) => setForm((f) => ({ ...f, revenue: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Funding Raised ($)</label>
              <input
                type="number"
                min="0"
                value={form.funding_raised}
                onChange={(e) => setForm((f) => ({ ...f, funding_raised: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customers</label>
              <input
                type="number"
                min="0"
                value={form.customers}
                onChange={(e) => setForm((f) => ({ ...f, customers: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Team Size</label>
              <input
                type="number"
                min="0"
                value={form.team_size}
                onChange={(e) => setForm((f) => ({ ...f, team_size: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jobs Created</label>
              <input
                type="number"
                min="0"
                value={form.jobs_created}
                onChange={(e) => setForm((f) => ({ ...f, jobs_created: e.target.value }))}
                className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Milestones</label>
            <textarea
              rows={2}
              value={form.milestones}
              onChange={(e) => setForm((f) => ({ ...f, milestones: e.target.value }))}
              placeholder="Key milestones achieved during this period..."
              className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Challenges</label>
            <textarea
              rows={2}
              value={form.challenges}
              onChange={(e) => setForm((f) => ({ ...f, challenges: e.target.value }))}
              placeholder="Current blockers or challenges..."
              className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Support Needed</label>
            <textarea
              rows={2}
              value={form.support_needed}
              onChange={(e) => setForm((f) => ({ ...f, support_needed: e.target.value }))}
              placeholder="Mentorship, intros, or resources needed from the incubator..."
              className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setEditingSurvey(null)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveSurvey('pending')}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer disabled:opacity-60"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveSurvey('submitted')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Submitting...' : 'Submit'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
