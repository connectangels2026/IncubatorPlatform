'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Shield,
  FileText,
  Lock,
  Users,
  GraduationCap,
  Search,
  X,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '@/services/apiClient';

type PolicyStatus = 'pending' | 'accepted' | 'rejected';

interface MentorPolicyItem {
  id: string;
  policy_id: string;
  title: string;
  category: string;
  version: string;
  publishedBy: string;
  publishedDate: string;
  status: PolicyStatus;
  description: string;
  body: string;
  signedName?: string;
  respondedDate?: string;
  rejectionReason?: string;
}

function PolicyIcon({ category }: { category: string }) {
  const cls = 'w-5 h-5 text-[#2563EB]';
  const c = category.toLowerCase();
  if (c.includes('compliance')) return <Shield className={cls} />;
  if (c.includes('legal') || c.includes('ip')) return <Lock className={cls} />;
  if (c.includes('people')) return <Users className={cls} />;
  if (c.includes('guideline')) return <GraduationCap className={cls} />;
  return <FileText className={cls} />;
}

export default function MentorPoliciesView() {
  const [policies, setPolicies] = useState<MentorPolicyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | PolicyStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);
  const [agreeChecked, setAgreeChecked] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.get('/mentor/policies');
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      setPolicies(rows);
    } catch (err: any) {
      setLoadError(err?.response?.data?.error || 'Failed to load policies.');
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const counts = useMemo(
    () => ({
      all: policies.length,
      pending: policies.filter((p) => p.status === 'pending').length,
      accepted: policies.filter((p) => p.status === 'accepted').length,
      rejected: policies.filter((p) => p.status === 'rejected').length,
    }),
    [policies]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return policies.filter((p) => {
      if (activeTab !== 'all' && p.status !== activeTab) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [policies, activeTab, search]);

  const selectedPolicy = policies.find((p) => p.id === selectedPolicyId) || null;

  const openDrawer = (id: string) => {
    setSelectedPolicyId(id);
    setAgreeChecked(false);
    setTypedName('');
    setShowRejectBox(false);
    setRejectReason('');
  };

  const handleAccept = async () => {
    if (!selectedPolicy || selectedPolicy.status !== 'pending' || submitting) return;
    if (!agreeChecked || !typedName.trim()) return;

    setSubmitting(true);
    try {
      const res = await apiClient.patch('/mentor/policies', {
        acceptance_id: selectedPolicy.id,
        action: 'accept',
        signature_name: typedName.trim(),
      });
      const updated = res.data?.data;
      const respondedDate = updated?.responded_at
        ? String(updated.responded_at).slice(0, 10)
        : new Date().toISOString().split('T')[0];

      setPolicies((prev) =>
        prev.map((p) =>
          p.id === selectedPolicy.id
            ? {
                ...p,
                status: 'accepted',
                signedName: updated?.signature_name || typedName.trim(),
                respondedDate,
                rejectionReason: undefined,
              }
            : p
        )
      );
      showToast(`Accepted "${selectedPolicy.title}"`, 'success');
      setSelectedPolicyId(null);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to accept policy.', 'error');
      fetchPolicies();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedPolicy || selectedPolicy.status !== 'pending' || submitting) return;
    if (!rejectReason.trim()) return;

    setSubmitting(true);
    try {
      const res = await apiClient.patch('/mentor/policies', {
        acceptance_id: selectedPolicy.id,
        action: 'reject',
        reason: rejectReason.trim(),
      });
      const updated = res.data?.data;
      const respondedDate = updated?.responded_at
        ? String(updated.responded_at).slice(0, 10)
        : new Date().toISOString().split('T')[0];

      setPolicies((prev) =>
        prev.map((p) =>
          p.id === selectedPolicy.id
            ? {
                ...p,
                status: 'rejected',
                rejectionReason: updated?.rejection_reason || rejectReason.trim(),
                respondedDate,
                signedName: undefined,
              }
            : p
        )
      );
      showToast(`Rejected "${selectedPolicy.title}"`, 'success');
      setSelectedPolicyId(null);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to reject policy.', 'error');
      fetchPolicies();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 md:px-6 lg:px-8 py-6 space-y-6">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[100] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2151]">Policies</h1>
          <p className="text-sm text-slate-500 mt-1">Review and accept incubator policies</p>
        </div>
        <button
          type="button"
          onClick={fetchPolicies}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-amber-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{counts.pending}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Accepted</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.accepted}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Rejected</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{counts.rejected}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">
            <XCircle className="w-5 h-5 text-rose-600" />
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg self-start">
          {(['all', 'pending', 'accepted', 'rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === tab ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tab}</span>
              <span
                className={`text-[10px] px-1.5 rounded-full ${
                  activeTab === tab ? 'bg-blue-50 text-[#2563EB]' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {counts[tab]}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search policies..."
            className="w-full text-xs pl-9 pr-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Error State */}
      {loadError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={fetchPolicies}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse">
              <div className="flex justify-between">
                <div className="w-10 h-10 rounded-xl bg-slate-200" />
                <div className="w-16 h-5 rounded-full bg-slate-200" />
              </div>
              <div className="h-4 w-2/3 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-4/5 bg-slate-100 rounded" />
              <div className="h-8 w-full bg-slate-100 rounded-lg mt-2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Shield className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">No policies found</p>
          <p className="text-xs text-slate-500 mt-1">
            There are no {activeTab === 'all' ? '' : activeTab} policies assigned to you yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const isPending = p.status === 'pending';
            return (
              <div
                key={p.id}
                className={`bg-white rounded-xl p-5 flex flex-col justify-between transition-all shadow-2xs hover:shadow-md ${
                  isPending ? 'border-2 border-amber-300' : 'border border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                      <PolicyIcon category={p.category} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 justify-end">
                      {isPending && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Action required
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize border ${
                          p.status === 'accepted'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : p.status === 'rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#1A2151]">{p.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {p.category}
                      </span>
                      <span>{p.version}</span>
                      {p.publishedDate && <span>· {p.publishedDate}</span>}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>
                  <p className="text-[11px] text-slate-400">Published by {p.publishedBy}</p>
                </div>

                <button
                  type="button"
                  onClick={() => openDrawer(p.id)}
                  className="mt-4 w-full py-2 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-[#1A2151] transition-colors cursor-pointer"
                >
                  View policy
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Right-side Drawer */}
      {selectedPolicy && (
        <div
          onClick={() => !submitting && setSelectedPolicyId(null)}
          className="fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-xl h-full shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold text-[#1A2151]">{selectedPolicy.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedPolicy.version} · Published by {selectedPolicy.publishedBy}
                  {selectedPolicy.publishedDate ? ` on ${selectedPolicy.publishedDate}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSelectedPolicyId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {selectedPolicy.status === 'accepted' && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Accepted{selectedPolicy.respondedDate ? ` on ${selectedPolicy.respondedDate}` : ''}
                  </p>
                  {selectedPolicy.signedName && (
                    <p>
                      Signed by: <span className="font-semibold">{selectedPolicy.signedName}</span>
                    </p>
                  )}
                </div>
              )}

              {selectedPolicy.status === 'rejected' && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" />
                    Rejected{selectedPolicy.respondedDate ? ` on ${selectedPolicy.respondedDate}` : ''}
                  </p>
                  {selectedPolicy.rejectionReason && (
                    <p>
                      Reason: <span className="italic">{selectedPolicy.rejectionReason}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 whitespace-pre-wrap text-xs text-slate-700 leading-relaxed font-mono">
                {selectedPolicy.body}
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-white shrink-0 space-y-3">
              {selectedPolicy.status === 'pending' ? (
                <>
                  {!showRejectBox ? (
                    <>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={submitting}
                          checked={agreeChecked}
                          onChange={(e) => setAgreeChecked(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>I have read and agree to this policy</span>
                      </label>
                      <input
                        type="text"
                        disabled={submitting}
                        value={typedName}
                        onChange={(e) => setTypedName(e.target.value)}
                        placeholder="Type your full name as e-signature"
                        className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2563EB] disabled:bg-slate-50"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setShowRejectBox(true)}
                          className="px-4 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={submitting || !agreeChecked || !typedName.trim()}
                          onClick={handleAccept}
                          className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Accept Policy
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <textarea
                        rows={2}
                        disabled={submitting}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason for rejecting this policy (required)..."
                        className="w-full text-xs p-2.5 rounded-lg border border-rose-200 focus:outline-none focus:border-rose-500 disabled:bg-slate-50"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setShowRejectBox(false)}
                          className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={submitting || !rejectReason.trim()}
                          onClick={handleReject}
                          className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Confirm Reject
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => showToast(`Downloaded "${selectedPolicy.title}.pdf"`, 'success')}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPolicyId(null)}
                    className="px-4 py-2 rounded-lg bg-[#1A2151] text-white text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
