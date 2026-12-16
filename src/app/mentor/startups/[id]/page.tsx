'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ExternalLink, FileText, Loader2, MessageSquare, Users } from 'lucide-react';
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

export default function MentorStartupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startup, setStartup] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [tab, setTab] = useState<TabKey>('overview');

  const [noteSessionId, setNoteSessionId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadDetail = useCallback(async () => {
    if (!id) return;
    if (DEMO_DETAILS[id]) {
      setStartup(DEMO_DETAILS[id].startup);
      setDocuments(DEMO_DETAILS[id].documents);
      setSessions(DEMO_DETAILS[id].sessions);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/mentor/dashboard', { params: { startup_id: id } });
      setStartup(res.data?.startup || null);
      setDocuments(res.data?.documents || []);
      setSessions(res.data?.sessions || []);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Failed to load startup details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteSessionId || !noteText.trim()) return;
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6 md:p-10">
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="h-6 bg-slate-200 rounded w-40" />
          <div className="h-28 bg-white border border-slate-200 rounded-xl" />
          <div className="h-64 bg-white border border-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !startup) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6 md:p-10 flex items-center justify-center">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <p className="text-sm font-semibold text-slate-900">{error || 'Startup not found'}</p>
          <Link
            href="/mentor/startups"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Startup Management</span>
          </Link>
        </div>
      </div>
    );
  }

  const teamMembers = Array.isArray(startup.team_members)
    ? startup.team_members
    : Array.isArray(startup.co_founders)
    ? startup.co_founders
    : [];
  const milestones = Array.isArray(startup.milestones) ? startup.milestones : [];

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'team', label: 'Team' },
    { key: 'business', label: 'Business Model' },
    { key: 'milestones', label: 'Milestones' },
    { key: 'documents', label: 'Documents' },
    { key: 'history', label: 'Mentoring History' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-8">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="max-w-6xl mx-auto space-y-6">
        <Link
          href="/mentor/startups"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2563EB]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Startup Management</span>
        </Link>

        {/* Header Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-[#1A2151]">{startup.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {startup.program}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {startup.status_label}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {startup.sector || 'Technology'} · Stage: {startup.stage || 'Idea'} · Founder: {startup.founder_name || startup.founder_email || '—'}
            </p>
          </div>
          <div className="w-full sm:w-48 space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Progress</span>
              <span className="font-semibold text-slate-800">{startup.progress ?? 0}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${startup.progress ?? 0}%` }} />
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === t.key
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs space-y-4">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Business Idea</h3>
                <p className="text-slate-600 leading-relaxed">{startup.description || startup.tagline || 'Not provided yet.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Problem</h3>
                <p className="text-slate-600 leading-relaxed">{startup.problem_statement || 'Not provided yet.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Solution</h3>
                <p className="text-slate-600 leading-relaxed">{startup.solution_description || 'Not provided yet.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Target Audience</h3>
                <p className="text-slate-600 leading-relaxed">{startup.target_audience || startup.target_market || 'Not provided yet.'}</p>
              </div>
            </div>
          )}

          {tab === 'team' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Users className="w-5 h-5 text-[#2563EB]" />
                  <div>
                    <p className="font-semibold text-slate-900">{startup.founder_name || 'Primary Founder'}</p>
                    <p className="text-slate-500">{startup.founder_email || 'No email listed'}</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-semibold">Founder</span>
              </div>
              {teamMembers.length === 0 ? (
                <p className="text-slate-400 text-center py-6">No additional team members listed.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {teamMembers.map((m: any, i: number) => (
                    <div key={i} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{m.name || 'Team Member'}</p>
                        <p className="text-slate-500">{m.role || 'Member'}</p>
                      </div>
                      {m.email && <span className="text-slate-400">{m.email}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'business' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Revenue Model</h3>
                <p className="text-slate-600 leading-relaxed">{startup.revenue_model || startup.business_model || 'Not provided yet.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Competitors</h3>
                <p className="text-slate-600 leading-relaxed">{startup.competitors || 'Not provided yet.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <h3 className="font-semibold text-[#1A2151]">Market Analysis</h3>
                <p className="text-slate-600 leading-relaxed">{startup.market_analysis || startup.target_market || 'Not provided yet.'}</p>
              </div>
            </div>
          )}

          {tab === 'milestones' && (
            milestones.length === 0 ? (
              <p className="text-slate-400 text-center py-8">No milestones recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {milestones.map((m: any, idx: number) => {
                  const done = Boolean(m?.completed || m?.status === 'completed');
                  return (
                    <div key={idx} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className={`w-4 h-4 ${done ? 'text-emerald-600' : 'text-slate-300'}`} />
                        <span className="font-medium text-slate-800">{m.title || m.name || `Milestone ${idx + 1}`}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {done ? 'Completed' : 'In progress'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === 'documents' && (
            documents.length === 0 ? (
              <p className="text-slate-400 text-center py-8">No documents uploaded by this startup yet.</p>
            ) : (
              <div className="space-y-2.5">
                {documents.map((doc) => (
                  <div key={doc.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-[#2563EB]" />
                      <div>
                        <p className="font-semibold text-slate-900">{doc.title}</p>
                        <p className="text-[11px] text-slate-500">{doc.category}</p>
                      </div>
                    </div>
                    {doc.url ? (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-semibold inline-flex items-center gap-1"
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
              <p className="text-slate-400 text-center py-8">No mentoring sessions recorded with this startup yet.</p>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => (
                  <div key={s.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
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
                        <span>{s.mentorFeedback ? 'Edit Notes / Feedback' : 'Add Notes / Feedback'}</span>
                      </button>
                    </div>
                    {s.mentorFeedback && (
                      <p className="p-2.5 rounded-lg bg-slate-50 text-slate-700">
                        <strong className="text-slate-900">Mentor Feedback:</strong> {s.mentorFeedback}
                      </p>
                    )}
                    {noteSessionId === s.id && (
                      <form onSubmit={handleSaveFeedback} className="space-y-2 pt-2">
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
                            <span>Save Feedback</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
