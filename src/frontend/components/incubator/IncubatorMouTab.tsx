'use client';

import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Plus, Upload, X } from 'lucide-react';
import { apiClient } from '@/services/apiClient';

export interface MouRecord {
  id: string;
  type: 'startup' | 'incubator' | 'investor';
  title: string;
  file_url?: string | null;
  signed_file_url?: string | null;
  party_a_id?: string | null;
  party_b_id?: string | null;
  partner_name?: string;
  startup_id?: string | null;
  collab_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  is_signed?: boolean;
  created_at?: string;
}

function formatDate(d?: string | null) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isExpiringSoon(endDate?: string | null, status?: string): boolean {
  if (!endDate || (status || '').toLowerCase() !== 'active') return false;
  const endMs = new Date(endDate).getTime();
  if (Number.isNaN(endMs)) return false;
  const daysLeft = Math.ceil((endMs - Date.now()) / (1000 * 60 * 60 * 24));
  return daysLeft >= 0 && daysLeft <= 30;
}

function getStatusBadge(status: string) {
  const s = (status || '').toLowerCase();
  if (s === 'active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s === 'pending') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (s === 'rejected') return 'bg-rose-50 text-rose-700 border-rose-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export const IncubatorMouTab: React.FC = () => {
  const [mous, setMous] = useState<MouRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadModalType, setUploadModalType] = useState<'startup' | 'incubator' | 'investor' | null>(null);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchMous = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/mous');
      setMous(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setMous([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMous();
  }, []);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadModalType || !title.trim()) {
      setErrorMsg('Title is required.');
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setErrorMsg('PDF must be 5MB or smaller.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('type', uploadModalType);
      fd.append('title', title.trim());
      if (startDate) fd.append('start_date', startDate);
      if (endDate) fd.append('end_date', endDate);
      fd.append('status', 'active');
      if (file) fd.append('file', file);

      await apiClient.post('/mous', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setUploadModalType(null);
      setTitle('');
      setStartDate('');
      setEndDate('');
      setFile(null);
      fetchMous();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'Failed to upload MOU.');
    } finally {
      setSaving(false);
    }
  };

  const sections: Array<{
    type: 'startup' | 'incubator' | 'investor';
    heading: string;
    subtitle: string;
  }> = [
    { type: 'startup', heading: 'Startup MOUs', subtitle: 'Incubator ↔ Startup agreements' },
    { type: 'incubator', heading: 'Incubator MOUs', subtitle: 'Co-incubator collaborations (Incubator ↔ Incubator)' },
    { type: 'investor', heading: 'Investor MOUs', subtitle: 'Incubator ↔ Investor partnerships' },
  ];

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading MOUs...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {sections.map((sec) => {
        const items = mous.filter((m) => m.type === sec.type);
        return (
          <div key={sec.type} className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{sec.heading}</h2>
                <p className="text-xs text-slate-500">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setTitle('');
                  setStartDate('');
                  setEndDate('');
                  setFile(null);
                  setUploadModalType(sec.type);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload MOU</span>
              </button>
            </div>

            {items.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No {sec.heading.toLowerCase()} yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {items.map((m) => {
                  const expiringSoon = isExpiringSoon(m.end_date, m.status);
                  return (
                    <div
                      key={m.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{m.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Partner: <span className="font-medium text-slate-700">{m.partner_name || '—'}</span>
                            {' • '}
                            {formatDate(m.start_date)} → {formatDate(m.end_date)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {expiringSoon && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            Expiring soon
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${getStatusBadge(
                            m.status
                          )}`}
                        >
                          {m.status}
                        </span>
                        {m.signed_file_url && (
                          <a
                            href={m.signed_file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Upload MOU Modal */}
      {uploadModalType && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !saving && setUploadModalType(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 capitalize">
                Upload {uploadModalType} MOU
              </h3>
              <button
                type="button"
                onClick={() => setUploadModalType(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-3.5">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">MOU Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cohort 2026 Partnership MOU"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    MOU Document (PDF, max 5MB)
                  </label>
                  <a
                    href="/samples/mou.docx"
                    download="sample-mou.docx"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-[#312e81] border border-indigo-200/80 text-[11px] font-semibold transition"
                  >
                    <Download className="w-3 h-3" />
                    <span>Sample MOU (.docx)</span>
                  </a>
                </div>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-1.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadModalType(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Save MOU</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
