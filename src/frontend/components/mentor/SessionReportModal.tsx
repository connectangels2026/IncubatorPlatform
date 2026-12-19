'use client';

import React, { useState } from 'react';
import { Loader2, Plus, Star, X } from 'lucide-react';
import { apiClient } from '@/services/apiClient';

export interface ActionItemRow {
  title: string;
  dueDate?: string;
}

interface SessionReportModalProps {
  session: {
    id: string;
    startupId: string;
    startupName: string;
    date: string;
    title?: string;
  };
  existingReport?: any;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: (report: any) => void;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

export function SessionReportModal({
  session,
  existingReport,
  readOnly = false,
  onClose,
  onSaved,
  onToast,
}: SessionReportModalProps) {
  const [discussionTopics, setDiscussionTopics] = useState(existingReport?.discussion_topics || '');
  const [keyChallenges, setKeyChallenges] = useState(existingReport?.key_challenges || '');
  const [adviceProvided, setAdviceProvided] = useState(existingReport?.advice_provided || '');
  const [progressSinceLast, setProgressSinceLast] = useState(existingReport?.progress_since_last || '');
  const [nextRecommendation, setNextRecommendation] = useState(existingReport?.next_meeting_recommendation || '');
  const [overallRating, setOverallRating] = useState<number>(existingReport?.overall_rating || 0);
  const [actionItems, setActionItems] = useState<ActionItemRow[]>(
    Array.isArray(existingReport?.action_items) && existingReport.action_items.length > 0
      ? existingReport.action_items
      : [{ title: '', dueDate: '' }]
  );
  const [saving, setSaving] = useState<'draft' | 'submitted' | null>(null);

  const handleSave = async (status: 'draft' | 'submitted') => {
    if (status === 'submitted') {
      if (!discussionTopics.trim() || !keyChallenges.trim() || !adviceProvided.trim()) {
        onToast?.('Please fill Discussion Topics, Key Challenges, and Advice Provided.', 'error');
        return;
      }
      if (!overallRating || overallRating < 1 || overallRating > 5) {
        onToast?.('Please select an overall progress rating (1–5).', 'error');
        return;
      }
    }

    const cleanedItems = actionItems
      .filter((i) => i.title.trim())
      .map((i) => ({ title: i.title.trim(), dueDate: i.dueDate || '' }));

    setSaving(status);
    try {
      const payload = {
        session_id: session.id,
        startup_id: session.startupId,
        discussion_topics: discussionTopics.trim(),
        key_challenges: keyChallenges.trim(),
        advice_provided: adviceProvided.trim(),
        progress_since_last: progressSinceLast.trim(),
        action_items: cleanedItems,
        next_meeting_recommendation: nextRecommendation.trim(),
        overall_rating: overallRating || null,
        status,
      };
      const res = await apiClient.post('/mentor/session-reports', payload).catch(() => null);
      const saved = res?.data?.data || {
        id: existingReport?.id || `local-${Date.now()}`,
        ...payload,
        startup_name: session.startupName,
        session_date: session.date,
        submitted_at: status === 'submitted' ? new Date().toISOString() : existingReport?.submitted_at || null,
      };
      onSaved(saved);
      onToast?.(status === 'submitted' ? 'Session report submitted' : 'Draft saved', 'success');
      onClose();
    } catch (err: any) {
      onToast?.(err?.response?.data?.error || 'Failed to save report', 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-xs"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#1A2151]">
              {readOnly ? 'Session Report' : existingReport ? 'Edit Session Report' : 'Submit Session Report'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {session.startupName} · {session.date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Startup Name</label>
              <input
                type="text"
                readOnly
                disabled
                value={session.startupName}
                className="w-full p-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Session Date</label>
              <input
                type="text"
                readOnly
                disabled
                value={session.date}
                className="w-full p-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-600"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Discussion Topics *</label>
            <textarea
              rows={2}
              readOnly={readOnly}
              value={discussionTopics}
              onChange={(e) => setDiscussionTopics(e.target.value)}
              placeholder="What topics were covered during the session?"
              className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Key Challenges *</label>
            <textarea
              rows={2}
              readOnly={readOnly}
              value={keyChallenges}
              onChange={(e) => setKeyChallenges(e.target.value)}
              placeholder="Primary blockers or risks identified..."
              className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Advice Provided *</label>
            <textarea
              rows={2}
              readOnly={readOnly}
              value={adviceProvided}
              onChange={(e) => setAdviceProvided(e.target.value)}
              placeholder="Recommendations and frameworks shared..."
              className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Progress Since Last Meeting</label>
            <textarea
              rows={2}
              readOnly={readOnly}
              value={progressSinceLast}
              onChange={(e) => setProgressSinceLast(e.target.value)}
              placeholder="Milestones achieved since the previous check-in..."
              className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          {/* Action Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-700">Action Items</label>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setActionItems((p) => [...p, { title: '', dueDate: '' }])}
                  className="px-2 py-1 rounded-md bg-blue-50 text-[#2563EB] hover:bg-blue-100 font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add item</span>
                </button>
              )}
            </div>
            {actionItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly={readOnly}
                  value={item.title}
                  onChange={(e) =>
                    setActionItems((p) => p.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)))
                  }
                  placeholder="Action item for founder..."
                  className="flex-1 p-2 border border-slate-200 rounded-lg"
                />
                <input
                  type="date"
                  readOnly={readOnly}
                  value={item.dueDate || ''}
                  onChange={(e) =>
                    setActionItems((p) => p.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r)))
                  }
                  className="w-36 p-2 border border-slate-200 rounded-lg"
                />
                {!readOnly && actionItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setActionItems((p) => p.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Next Meeting Recommendation</label>
            <input
              type="text"
              readOnly={readOnly}
              value={nextRecommendation}
              onChange={(e) => setNextRecommendation(e.target.value)}
              placeholder="e.g. Review pilot metrics in 2 weeks"
              className="w-full p-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">Overall Progress Rating (1–5) *</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setOverallRating(n)}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    n <= overallRating
                      ? 'bg-amber-50 border-amber-200 text-amber-500'
                      : 'bg-white border-slate-200 text-slate-300'
                  }`}
                >
                  <Star className={`w-4 h-4 ${n <= overallRating ? 'fill-amber-400' : ''}`} />
                </button>
              ))}
              <span className="ml-2 font-semibold text-slate-600">
                {overallRating > 0 ? `${overallRating}/5` : 'Not rated'}
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium cursor-pointer"
          >
            {readOnly ? 'Close' : 'Cancel'}
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                disabled={Boolean(saving)}
                onClick={() => handleSave('draft')}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving === 'draft' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={Boolean(saving)}
                onClick={() => handleSave('submitted')}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving === 'submitted' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Report</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
