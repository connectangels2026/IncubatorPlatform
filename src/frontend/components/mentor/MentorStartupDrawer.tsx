'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '@/services/apiClient';

type TabKey = 'overview' | 'team' | 'business' | 'milestones' | 'documents' | 'history';

const DEMO_DETAILS: Record<string, { startup: any; documents: any[]; sessions: any[] }> = {
  'demo-eduspark': {
    startup: {
      id: 'demo-eduspark',
      name: 'EduSpark',
      program: 'Pre-Incubator',
      status_label: 'Active',
      sector: 'EdTech',
      stage: 'Idea',
      progress: 35,
      founder_name: 'Priya Sharma',
      founder_email: 'priya.sharma@eduspark.demo',
      description: '[DEMO] AI-powered micro-learning and adaptive exam prep companion for K-12 students.',
      problem_statement: 'Students struggle with one-size-fits-all video lectures and lack personalized revision loops.',
      solution_description: 'Adaptive 5-minute interactive practice modules that adjust difficulty in real time.',
      target_market: 'K-12 students and coaching institutes across Tier-1 & Tier-2 cities.',
      revenue_model: 'Freemium SaaS ($9/mo)',
      competitors: 'Byju’s, Khan Academy, Quizizz',
      market_analysis: '$4.2B K-12 supplementary edtech TAM in India.',
      team_members: [
        { name: 'Priya Sharma', role: 'Co-Founder & CEO', email: 'priya.sharma@eduspark.demo' },
        { name: 'Arjun Nair', role: 'Co-Founder & CTO', email: 'arjun@eduspark.demo' },
      ],
      milestones: [
        { title: 'Complete 30 student discovery interviews', completed: true },
        { title: 'Launch clickable MVP for Grade 8 Math', completed: false },
      ],
    },
    documents: [],
    sessions: [
      {
        id: 'demo-s1',
        title: '[DEMO] Discovery & MVP Scoping',
        date: '2026-12-09',
        time: '10:00',
        status: 'completed',
        mentorFeedback: '[DEMO] Strong problem clarity. Focus on validating retention with 20 pilot students.',
      },
    ],
  },
  'demo-paynest': {
    startup: {
      id: 'demo-paynest',
      name: 'PayNest',
      program: 'Incubator',
      status_label: 'On Hold',
      sector: 'FinTech',
      stage: 'MVP',
      progress: 70,
      founder_name: 'Rahul Mehta',
      founder_email: 'rahul.mehta@paynest.demo',
      description: '[DEMO] Automated B2B invoice reconciliation and instant vendor payout platform for SMBs.',
      problem_statement: 'Finance teams waste 15+ hours weekly matching GST invoices, bank feeds, and vendor approvals.',
      solution_description: 'One-click ERP sync with automated 3-way matching and scheduled UPI/NEFT payouts.',
      target_market: 'Mid-market D2C brands and manufacturing SMBs (50-500 employees).',
      revenue_model: 'Monthly SaaS fee + transaction basis points',
      competitors: 'RazorpayX, Open, Zoho Books',
      market_analysis: '$12B SMB B2B payments & treasury automation market.',
      team_members: [
        { name: 'Rahul Mehta', role: 'Founder & CEO', email: 'rahul.mehta@paynest.demo' },
        { name: 'Sneha Kulkarni', role: 'Head of Engineering', email: 'sneha@paynest.demo' },
      ],
      milestones: [
        { title: 'Integrate Tally & Zoho Books sandbox', completed: true },
        { title: 'Complete RBI PA/PG compliance review', completed: false },
      ],
    },
    documents: [],
    sessions: [
      {
        id: 'demo-s2',
        title: '[DEMO] GTM & Compliance Review',
        date: '2026-12-12',
        time: '15:00',
        status: 'completed',
        mentorFeedback: '[DEMO] Solid MVP traction. Keep onboarding paused until banking partner KYC sign-off completes.',
      },
    ],
  },
};

export function MentorStartupDrawer({
  startupId,
  onClose,
}: {
  startupId: string | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startup, setStartup] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [tab, setTab] = useState<TabKey>('overview');
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [noteSessionId, setNoteSessionId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (!startupId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startupId, onClose]);

  const loadDetail = useCallback(async () => {
    if (!startupId) return;
    setTab('overview');
    setNoteSessionId(null);
    if (DEMO_DETAILS[startupId]) {
      setStartup(DEMO_DETAILS[startupId].startup);
      setDocuments(DEMO_DETAILS[startupId].documents);
      setSessions(DEMO_DETAILS[startupId].sessions);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/mentor/dashboard', { params: { startup_id: startupId } });
      setStartup(res.data?.startup || null);
      setDocuments(res.data?.documents || []);
      setSessions(res.data?.sessions || []);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to load startup details');
    } finally {
      setLoading(false);
    }
  }, [startupId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!startupId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [startupId]);

  if (!startupId) return null;

  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteSessionId || !noteText.trim()) return;
    if (DEMO_DETAILS[startupId]) {
      setSessions((prev) =>
        prev.map((s) => (s.id === noteSessionId ? { ...s, mentorFeedback: noteText.trim() } : s))
      );
      showToast('Session feedback saved');
      setNoteSessionId(null);
      setNoteText('');
      return;
    }
    setSavingNote(true);
    try {
      await apiClient.post('/mentor/dashboard', {
        action: 'submit_feedback',
        session_id: noteSessionId,
        mentor_feedback: noteText.trim(),
      });
      showToast('Session feedback saved');
      setNoteSessionId(null);
      setNoteText('');
      await loadDetail();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to save feedback', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(startupId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {}
  };

  const initials = (startup?.name || 'ST')
    .split(/\s+/)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase() || '')
    .join('');

  const teamMembers = Array.isArray(startup?.team_members)
    ? startup.team_members
    : Array.isArray(startup?.co_founders)
    ? startup.co_founders
    : [];
  const milestones = Array.isArray(startup?.milestones) ? startup.milestones : [];
  const completedMilestones = milestones.filter((m: any) => m?.completed || m?.status === 'completed').length;

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'team', label: 'Team' },
    { key: 'business', label: 'Business Model' },
    { key: 'milestones', label: 'Milestones' },
    { key: 'documents', label: 'Documents' },
    { key: 'history', label: 'Mentoring History' },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
    >
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[60] px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className={`bg-white/85 backdrop-blur-xl border border-white/40 shadow-2xl flex flex-col overflow-hidden transition-all duration-200 animate-in zoom-in-95 fade-in ${
          expanded
            ? 'w-screen h-screen rounded-none'
            : 'w-full h-[94vh] rounded-t-2xl sm:w-[95vw] sm:max-w-4xl sm:h-auto sm:max-h-[88vh] sm:rounded-2xl'
        }`}
      >
        {/* Header */}
        <div className="shrink-0 px-6 py-4 border-b border-slate-200/70 bg-gradient-to-r from-indigo-50/90 via-white/80 to-blue-50/90 space-y-3">
          {loading ? (
            <div className="animate-pulse flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-200" />
                <div className="space-y-2">
                  <div className="h-4 w-40 bg-slate-200 rounded" />
                  <div className="h-3 w-56 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-8 w-16 bg-slate-100 rounded-lg" />
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-[#2563EB] font-bold flex items-center justify-center text-sm shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-[#1A2151] truncate">
                        {startup?.name || 'Startup'}
                      </h2>
                      {startup?.program && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {startup.program}
                        </span>
                      )}
                      {startup?.status_label && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            startup.status_label === 'Completed'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : startup.status_label === 'On Hold'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {startup.status_label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {startup?.sector || 'Technology'} · {startup?.stage || 'Idea'} ·{' '}
                      {startup?.founder_name || startup?.founder_email || 'Founder'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    title={expanded ? 'Restore width' : 'Expand'}
                    className="hidden md:flex w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 items-center justify-center cursor-pointer"
                  >
                    {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close drawer"
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] rounded-full transition-all"
                    style={{ width: `${startup?.progress ?? 0}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                  {startup?.progress ?? 0}%
                </span>
              </div>
            </>
          )}
        </div>

        {/* Sticky Underline Tab Bar */}
        <div className="shrink-0 px-6 border-b border-slate-200 bg-white overflow-x-auto">
          <div className="flex items-center gap-5">
            {tabs.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`py-3 text-xs font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[#2563EB] text-[#2563EB]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 text-xs">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-slate-100 rounded-xl" />
              <div className="h-24 bg-slate-100 rounded-xl" />
              <div className="h-24 bg-slate-100 rounded-xl" />
            </div>
          ) : error || !startup ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
              <p className="text-sm font-semibold text-slate-800">{error || 'Startup not found'}</p>
              <p className="text-xs text-slate-500">Unable to load this startup profile.</p>
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { label: 'Business Idea', value: startup.description || startup.tagline },
                    { label: 'Problem', value: startup.problem_statement },
                    { label: 'Solution', value: startup.solution_description },
                    { label: 'Target Audience', value: startup.target_audience || startup.target_market },
                  ].map((c) => (
                    <div key={c.label} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {c.label}
                      </h3>
                      <p className="text-slate-700 leading-relaxed">{c.value || 'Not provided yet.'}</p>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'team' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-blue-50 text-[#2563EB] flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{startup.founder_name || 'Primary Founder'}</p>
                        <p className="text-slate-500">{startup.founder_email || 'No email listed'}</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-semibold">
                      Founder
                    </span>
                  </div>
                  {teamMembers.length === 0 ? (
                    <p className="text-slate-400 text-center py-6">No additional team members listed.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {teamMembers.map((m: any, i: number) => (
                        <div key={i} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{m.name || 'Team Member'}</p>
                            <p className="text-slate-500 truncate">{m.role || 'Member'}</p>
                          </div>
                          {m.email && <span className="text-slate-400 truncate text-[11px]">{m.email}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'business' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { label: 'Revenue Model', value: startup.revenue_model || startup.business_model },
                    { label: 'Competitors', value: startup.competitors },
                    { label: 'Market Analysis', value: startup.market_analysis || startup.target_market },
                  ].map((c) => (
                    <div key={c.label} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {c.label}
                      </h3>
                      <p className="text-slate-700 leading-relaxed">{c.value || 'Not provided yet.'}</p>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'milestones' && (
                milestones.length === 0 ? (
                  <p className="text-slate-400 text-center py-10">No milestones recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        {completedMilestones} of {milestones.length} completed
                      </span>
                      <span className="font-semibold tabular-nums">
                        {Math.round((completedMilestones / milestones.length) * 100)}%
                      </span>
                    </div>
                    <div className="space-y-2">
                      {milestones.map((m: any, idx: number) => {
                        const done = Boolean(m?.completed || m?.status === 'completed');
                        return (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5">
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 ${done ? 'text-emerald-600' : 'text-slate-300'}`}
                              />
                              <span className={`font-medium ${done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
                                {m.title || m.name || `Milestone ${idx + 1}`}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                                done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {done ? 'Done' : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              )}

              {tab === 'documents' && (
                documents.length === 0 ? (
                  <p className="text-slate-400 text-center py-10">No documents uploaded by this startup yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{doc.title}</p>
                            <p className="text-[11px] text-slate-500">{doc.category}</p>
                          </div>
                        </div>
                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-semibold inline-flex items-center gap-1 shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View / Download</span>
                          </a>
                        ) : (
                          <span className="text-slate-400">Unavailable</span>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}

              {tab === 'history' && (
                sessions.length === 0 ? (
                  <p className="text-slate-400 text-center py-10">No mentoring sessions recorded yet.</p>
                ) : (
                  <div className="space-y-4 pl-3 border-l-2 border-slate-200">
                    {sessions.map((s) => (
                      <div key={s.id} className="relative pl-4 space-y-2">
                        <div className="absolute -left-[9px] top-1.5 w-3 h-3 rounded-full bg-[#2563EB] border-2 border-white" />
                        <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div>
                              <p className="font-semibold text-slate-900">{s.title}</p>
                              <p className="text-[11px] text-slate-500">
                                {s.date} {s.time ? `· ${s.time}` : ''} · {s.status}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteSessionId(s.id);
                                setNoteText(s.mentorFeedback || '');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{s.mentorFeedback ? 'Edit Feedback' : 'Add Feedback'}</span>
                            </button>
                          </div>
                          {s.mentorFeedback && (
                            <p className="p-2.5 rounded-lg bg-slate-50 text-slate-700">
                              <strong className="text-slate-900">Mentor Feedback:</strong> {s.mentorFeedback}
                            </p>
                          )}
                          {noteSessionId === s.id && (
                            <form onSubmit={handleSaveFeedback} className="space-y-2 pt-1">
                              <textarea
                                rows={3}
                                required
                                value={noteText}
                                onChange={(e) => setNoteText(e.target.value)}
                                placeholder="Add session notes or feedback..."
                                className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setNoteSessionId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={savingNote}
                                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                >
                                  {savingNote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                  <span>Save</span>
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-mono text-[11px] cursor-pointer"
          >
            <span>ID: {startupId}</span>
            {copiedId ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
