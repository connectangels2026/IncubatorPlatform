'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/services/apiClient';
import { Modal } from '@/frontend/components/ui/Modal';
import {
  ShieldCheck,
  Eye,
  Download,
  Check,
  Loader2,
  FileText,
} from 'lucide-react';

interface PublishedPolicy {
  id: string;
  title: string;
  party_name?: string | null;
  reg_number?: string | null;
  version?: string;
  file_url?: string | null;
  start_date?: string | null;
  created_at: string;
  accepted?: boolean;
  accepted_at?: string | null;
}

function parsePolicyContent(partyName?: string | null): { category: string; content: string } {
  if (!partyName) return { category: 'Policy', content: '' };
  try {
    const parsed = JSON.parse(partyName);
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        category: parsed.category || 'Policy',
        content: parsed.content || '',
      };
    }
  } catch {
    // Plain text fallback
  }
  return { category: partyName, content: '' };
}

function formatDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export const PublishedPoliciesView: React.FC<{ readOnly?: boolean }> = ({ readOnly = false }) => {
  const [policies, setPolicies] = useState<PublishedPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [viewingPolicy, setViewingPolicy] = useState<PublishedPolicy | null>(null);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/policies');
      setPolicies(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error('Failed to fetch published policies:', err);
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleAccept = async (policy: PublishedPolicy): Promise<boolean> => {
    if (readOnly || policy.accepted || acceptingId) return false;
    setAcceptingId(policy.id);
    setAcceptError(null);
    try {
      const res = await apiClient.post('/policies/accept', { policy_id: policy.id });
      if (res.data?.success) {
        setPolicies((prev) =>
          prev.map((p) =>
            p.id === policy.id
              ? { ...p, accepted: true, accepted_at: res.data.accepted_at || new Date().toISOString() }
              : p
          )
        );
        return true;
      }
      setAcceptError(res.data?.error || 'Failed to record policy acceptance.');
      return false;
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Failed to record policy acceptance.';
      console.error('Failed to accept policy:', msg);
      setAcceptError(msg);
      return false;
    } finally {
      setAcceptingId(null);
    }
  };

  const handleDownloadPdf = async (policy: PublishedPolicy) => {
    if (policy.file_url && !policy.file_url.endsWith('.txt')) {
      window.open(policy.file_url, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const { jsPDF } = await import('jspdf');
      const meta = parsePolicyContent(policy.party_name);
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 48;
      let y = 52;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.setTextColor(15, 23, 42);
      pdf.text(policy.title, margin, y);
      y += 20;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `${policy.version || policy.reg_number || 'v1.0'}  •  Updated ${formatDate(policy.start_date || policy.created_at)}`,
        margin,
        y
      );
      y += 14;

      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 22;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10.5);
      pdf.setTextColor(30, 41, 59);
      const lines = pdf.splitTextToSize(meta.content || 'No content provided.', pageWidth - margin * 2);
      lines.forEach((line: string) => {
        if (y > pageHeight - 50) {
          pdf.addPage();
          y = 52;
        }
        pdf.text(line, margin, y);
        y += 15;
      });

      pdf.save(`${policy.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${policy.version || 'v1.0'}.pdf`);
    } catch (err) {
      console.error('Failed to export policy PDF:', err);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Incubator Policies</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Review published governance and compliance policies from your host incubator.
        </p>
      </div>

      {acceptError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {acceptError}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
          <span>Loading policies...</span>
        </div>
      ) : policies.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800">No published policies yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Your incubator has not published any policies for your role yet.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Policy</th>
                  <th className="py-3 px-4">Version</th>
                  <th className="py-3 px-4">Updated Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {policies.map((policy) => (
                  <tr key={policy.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <span>{policy.title}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                      {policy.version || policy.reg_number || 'v1.0'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatDate(policy.start_date || policy.created_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewingPolicy(policy)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(policy)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                        {policy.accepted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3.5 h-3.5" />
                            <span>Agreed</span>
                          </span>
                        ) : !readOnly ? (
                          <button
                            type="button"
                            disabled={acceptingId === policy.id}
                            onClick={() => handleAccept(policy)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer disabled:opacity-60"
                          >
                            {acceptingId === policy.id && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>I agree</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Read-only Policy Viewer Modal */}
      <Modal
        isOpen={Boolean(viewingPolicy)}
        onClose={() => setViewingPolicy(null)}
        title={viewingPolicy?.title || 'Policy'}
        maxWidth="lg"
      >
        {viewingPolicy && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 pb-3 border-b border-slate-100">
              <span>
                Version: <strong>{viewingPolicy.version || viewingPolicy.reg_number || 'v1.0'}</strong>
              </span>
              <span>Updated: {formatDate(viewingPolicy.start_date || viewingPolicy.created_at)}</span>
            </div>
            <div className="max-h-[55vh] overflow-y-auto text-xs leading-relaxed text-slate-700 whitespace-pre-wrap bg-slate-50/70 rounded-xl border border-slate-200/80 p-4">
              {parsePolicyContent(viewingPolicy.party_name).content || 'No text content provided.'}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleDownloadPdf(viewingPolicy)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              {!viewingPolicy.accepted && !readOnly && (
                <button
                  type="button"
                  disabled={acceptingId === viewingPolicy.id}
                  onClick={async () => {
                    const ok = await handleAccept(viewingPolicy);
                    if (ok) {
                      setViewingPolicy((prev) => (prev ? { ...prev, accepted: true } : null));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white cursor-pointer disabled:opacity-60"
                >
                  {acceptingId === viewingPolicy.id && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>I agree</span>
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
