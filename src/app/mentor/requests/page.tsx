'use client';

import React, { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { apiClient } from '@/services/apiClient';
import { CheckCircle2, Loader2, XCircle, Inbox } from 'lucide-react';

interface MentorRequestRow {
  id: string;
  startup_id: string;
  status: string;
  notes?: string | null;
  created_at: string;
  startup?: {
    id: string;
    startup_name?: string;
    sector?: string;
    stage?: string;
  } | null;
}

function MentorRequestsInner() {
  const [rows, setRows] = useState<MentorRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'active' | 'declined'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineTarget, setDeclineTarget] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    let active = true;
    apiClient
      .get('/mentor/requests')
      .then((res) => {
        if (active) setRows(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => {
        if (active) showToast('Failed to load mentorship requests', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(
    () => ({
      pending: rows.filter((r) => r.status === 'pending').length,
      active: rows.filter((r) => r.status === 'active').length,
      declined: rows.filter((r) => r.status === 'declined').length,
    }),
    [rows]
  );

  const filtered = useMemo(() => rows.filter((r) => r.status === tab), [rows, tab]);

  const handleAction = async (id: string, action: 'accept' | 'decline', reason?: string) => {
    setBusyId(id);
    try {
      await apiClient.patch('/mentor/requests', { request_id: id, action, reason });
      const nextStatus = action === 'accept' ? 'active' : 'declined';
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r))
      );
      setDeclineTarget(null);
      setDeclineReason('');
      showToast(action === 'accept' ? 'Request accepted' : 'Request declined', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 md:px-6 lg:px-8 py-6 space-y-6">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-[#1A2151]">Mentorship Requests</h1>
        <p className="text-sm text-slate-500 mt-1">
          Accept or decline startup allocation requests from your incubator.
        </p>
      </div>

      <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg w-fit">
        {(['pending', 'active', 'declined'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
              tab === t ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t === 'active' ? 'Accepted' : t} ({counts[t]})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">No {tab} requests</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#1A2151]">
                    {r.startup?.startup_name || 'Startup'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {r.startup?.sector || '—'} · {r.startup?.stage || '—'}
                  </span>
                </div>
                {r.notes && <p className="text-slate-600 whitespace-pre-line">{r.notes}</p>}
                <p className="text-[11px] text-slate-400">
                  Requested {new Date(r.created_at).toLocaleDateString()}
                </p>
              </div>

              {r.status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => setDeclineTarget(r.id)}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => handleAction(r.id, 'accept')}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {busyId === r.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Accept
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {declineTarget && (
        <div
          onClick={() => setDeclineTarget(null)}
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-[#1A2151]">Decline Request</h3>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="Reason for declining (required)..."
              className="w-full p-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!declineReason.trim() || busyId === declineTarget}
                onClick={() => handleAction(declineTarget, 'decline', declineReason)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MentorRequestsPage() {
  return (
    <ProtectedRoute>
      <MentorRequestsInner />
    </ProtectedRoute>
  );
}
