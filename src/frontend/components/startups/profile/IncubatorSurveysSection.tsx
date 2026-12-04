'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiClient } from '@/services/apiClient';
import { StartupItem } from '../types';
import {
  ClipboardList,
  Lock,
  Unlock,
  Bell,
  Download,
  TrendingUp,
  DollarSign,
  Users,
  Briefcase,
  CheckCircle2,
  Clock,
  Loader2,
  Check,
} from 'lucide-react';

interface StartupSurvey {
  id: string;
  startup_id: string;
  survey_no: number;
  status: string;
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

interface IncubatorSurveysSectionProps {
  startup: StartupItem;
}

function formatMoney(val: number) {
  const num = Number(val) || 0;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toLocaleString()}`;
}

function formatDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export const IncubatorSurveysSection: React.FC<IncubatorSurveysSectionProps> = ({ startup }) => {
  const [surveys, setSurveys] = useState<StartupSurvey[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestedDone, setRequestedDone] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchSurveys = useCallback(async () => {
    if (!startup?.id) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/incubator/startups/${startup.id}/surveys`);
      setSurveys(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error('Failed to fetch startup surveys:', err);
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, [startup?.id]);

  useEffect(() => {
    fetchSurveys();
  }, [fetchSurveys]);

  const latestSubmitted = useMemo(() => {
    const submitted = surveys.filter((s) => (s.status || '').toLowerCase() === 'submitted');
    if (submitted.length > 0) return submitted[submitted.length - 1];
    return surveys[surveys.length - 1] || null;
  }, [surveys]);

  const handleToggleLock = async (survey: StartupSurvey) => {
    setTogglingId(survey.id);
    const nextLock = !survey.is_locked;
    setSurveys((prev) => prev.map((s) => (s.id === survey.id ? { ...s, is_locked: nextLock } : s)));
    try {
      await apiClient.patch(`/incubator/startups/${startup.id}/surveys`, {
        surveyId: survey.id,
        is_locked: nextLock,
      });
    } catch {
      setSurveys((prev) => prev.map((s) => (s.id === survey.id ? { ...s, is_locked: survey.is_locked } : s)));
    } finally {
      setTogglingId(null);
    }
  };

  const handleRequestSurvey = async () => {
    if (requesting) return;
    setRequesting(true);
    try {
      await apiClient.post(`/incubator/startups/${startup.id}/surveys`, {});
      setRequestedDone(true);
      setTimeout(() => setRequestedDone(false), 3000);
      fetchSurveys();
    } catch (err) {
      console.error('Failed to request survey:', err);
    } finally {
      setRequesting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const autoTable = autoTableModule.default;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 40;

      const drawWatermark = () => {
        doc.saveGraphicsState();
        if (typeof (doc as any).GState === 'function') {
          doc.setGState(new (doc as any).GState({ opacity: 0.14 }));
        }
        doc.setTextColor(203, 213, 225);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(88);
        doc.text('ARBA360', pageWidth / 2, pageHeight / 2 + 28, { align: 'center', angle: 45 });
        doc.restoreGraphicsState();
      };

      drawWatermark();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(`${startup.name || startup.startup_name || 'Startup'} — Survey Report`, margin, margin + 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated: ${new Date().toLocaleDateString('en-US')}`, pageWidth - margin, margin + 12, {
        align: 'right',
      });

      doc.setDrawColor(37, 99, 235);
      doc.setLineWidth(1.2);
      doc.line(margin, margin + 24, pageWidth - margin, margin + 24);

      const rows = surveys.map((s) => [
        `Survey ${s.survey_no}`,
        s.is_locked ? 'Locked' : (s.status || '').toLowerCase() === 'submitted' ? 'Submitted' : 'Due',
        formatMoney(s.revenue),
        formatMoney(s.funding_raised),
        String(s.customers || 0),
        String(s.team_size || 0),
        String(s.jobs_created || 0),
        formatDate(s.submitted_at || s.created_at),
      ]);

      autoTable(doc, {
        startY: margin + 40,
        margin: { left: margin, right: margin, bottom: 40 },
        head: [['Survey', 'Status', 'Revenue', 'Funding', 'Customers', 'Team', 'Jobs', 'Date']],
        body: rows.length > 0 ? rows : [['No surveys recorded', '', '', '', '', '', '', '']],
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 6 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        willDrawPage: (data) => {
          if (data.pageNumber > 1) drawWatermark();
        },
      });

      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`Arba360  •  ${startup.name || 'Startup'}`, margin, pageHeight - 18);
        doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 18, { align: 'right' });
      }

      doc.save(`${(startup.name || 'Startup').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Surveys.pdf`);
    } finally {
      setExporting(false);
    }
  };

  // Growth chart geometry
  const chartData = useMemo(() => {
    if (surveys.length === 0) return null;
    const width = 560;
    const height = 140;
    const padX = 36;
    const padY = 18;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;
    const maxVal = Math.max(
      1,
      ...surveys.map((s) => Math.max(Number(s.revenue) || 0, Number(s.funding_raised) || 0))
    );
    const getX = (idx: number) =>
      surveys.length === 1 ? padX + usableW / 2 : padX + (idx / (surveys.length - 1)) * usableW;
    const getY = (val: number) => padY + usableH - ((Number(val) || 0) / maxVal) * usableH;

    return {
      width,
      height,
      padX,
      padY,
      usableH,
      maxVal,
      getX,
      getY,
      revPoints: surveys.map((s, i) => `${getX(i)},${getY(s.revenue)}`).join(' '),
      fundPoints: surveys.map((s, i) => `${getX(i)},${getY(s.funding_raised)}`).join(' '),
    };
  }, [surveys]);

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Startup Surveys (Read-only)</h4>
          <p className="text-xs text-slate-500">
            Review periodic metrics, lock submissions, or request a new survey update.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRequestSurvey}
            disabled={requesting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer disabled:opacity-60"
          >
            {requesting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : requestedDone ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>{requestedDone ? 'Requested' : 'Request survey'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition cursor-pointer disabled:opacity-60"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-slate-50/70 rounded-xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading surveys...</span>
        </div>
      ) : surveys.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
          <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-xs font-medium text-slate-700">No surveys submitted yet</p>
          <p className="text-[11px] text-slate-500 mt-1">
            Click &ldquo;Request survey&rdquo; to prompt the startup to fill their first survey.
          </p>
        </div>
      ) : (
        <>
          {/* Latest Values Summary Card */}
          {latestSubmitted && (
            <div className="bg-slate-50/70 rounded-xl border border-slate-200/90 p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-800">
                  Latest Values (Survey {latestSubmitted.survey_no})
                </span>
                <span className="text-[11px] text-slate-500">
                  {formatDate(latestSubmitted.submitted_at || latestSubmitted.created_at)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="bg-white rounded-lg border border-slate-200/70 p-2.5">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <DollarSign className="w-3 h-3 text-blue-600" /> Revenue
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {formatMoney(latestSubmitted.revenue)}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/70 p-2.5">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-emerald-600" /> Funding
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {formatMoney(latestSubmitted.funding_raised)}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/70 p-2.5">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Users className="w-3 h-3 text-slate-500" /> Customers
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {latestSubmitted.customers || 0}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/70 p-2.5">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Users className="w-3 h-3 text-slate-500" /> Team Size
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {latestSubmitted.team_size || 0}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/70 p-2.5">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Briefcase className="w-3 h-3 text-slate-500" /> Jobs Created
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {latestSubmitted.jobs_created || 0}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Growth Chart Across Surveys */}
          {chartData && (
            <div className="bg-white rounded-xl border border-slate-200/90 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">Growth Across Surveys</span>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-blue-600" /> Revenue
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" /> Funding
                  </span>
                </div>
              </div>
              <svg viewBox={`0 0 ${chartData.width} ${chartData.height}`} className="w-full h-36">
                {surveys.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.2"
                      points={chartData.fundPoints}
                    />
                    <polyline
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="2.2"
                      points={chartData.revPoints}
                    />
                  </>
                )}
                {surveys.map((s, idx) => {
                  const cx = chartData.getX(idx);
                  return (
                    <g key={s.id}>
                      <circle cx={cx} cy={chartData.getY(s.funding_raised)} r="3.5" fill="#10b981" />
                      <circle cx={cx} cy={chartData.getY(s.revenue)} r="3.5" fill="#2563eb" />
                      <text x={cx} y={chartData.height - 4} fontSize="9" textAnchor="middle" fill="#64748b">
                        S{s.survey_no}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Surveys List */}
          <div className="bg-white rounded-xl border border-slate-200/90 divide-y divide-slate-100">
            {surveys.map((s) => {
              const isSubmitted = (s.status || '').toLowerCase() === 'submitted';
              return (
                <div key={s.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900">Survey {s.survey_no}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        s.is_locked
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : isSubmitted
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {s.is_locked ? (
                        <Lock className="w-3 h-3" />
                      ) : isSubmitted ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{s.is_locked ? 'Locked' : isSubmitted ? 'Submitted' : 'Due'}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDate(s.submitted_at || s.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-600">
                      Rev: <strong>{formatMoney(s.revenue)}</strong> • Fund:{' '}
                      <strong>{formatMoney(s.funding_raised)}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={togglingId === s.id}
                      onClick={() => handleToggleLock(s)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                        s.is_locked
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {s.is_locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      <span>{s.is_locked ? 'Unlock' : 'Lock'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
