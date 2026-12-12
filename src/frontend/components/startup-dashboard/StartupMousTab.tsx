'use client';

import React, { useEffect, useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { supabase } from '@/backend/lib/supabase';

interface StartupMouItem {
  id: string;
  type: string;
  title: string;
  partner_name?: string;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  signed_file_url?: string | null;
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

export const StartupMousTab: React.FC<{ startupId?: string }> = ({ startupId }) => {
  const [mous, setMous] = useState<StartupMouItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [res, dealsRes] = await Promise.all([
          apiClient.get('/startup/mous', {
            params: startupId ? { startup_id: startupId } : undefined,
          }),
          startupId
            ? supabase
                .from('deals')
                .select('id, status, mou_url, investor_doc_url, updated_at, investor_profiles(full_name, organization_name)')
                .eq('startup_id', startupId)
                .not('investor_doc_url', 'is', null)
            : Promise.resolve({ data: [] as any[] }),
        ]);

        const baseMous: StartupMouItem[] = Array.isArray(res.data?.data) ? res.data.data : [];
        const dealMous: StartupMouItem[] = await Promise.all(
          (dealsRes.data || []).map(async (d: any) => {
            const path = d.investor_doc_url || d.mou_url;
            let signedUrl: string | null = null;
            if (path) {
              const { data: sData } = await supabase.storage
                .from('deal-docs')
                .createSignedUrl(path, 3600);
              signedUrl = sData?.signedUrl || null;
            }
            const inv = d.investor_profiles || {};
            return {
              id: `deal-mou-${d.id}`,
              type: 'Investor MOU',
              title: `Investor MOU — ${inv.full_name || 'Investor'}`,
              partner_name: inv.organization_name || 'Investor',
              start_date: d.updated_at,
              end_date: null,
              status: 'active',
              signed_file_url: signedUrl,
            };
          })
        );
        if (active) setMous([...dealMous, ...baseMous]);
      } catch {
        if (active) setMous([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [startupId]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">MOUs</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          View incubator, co-incubator, and investor MOUs associated with your startup.
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
          <span>Loading MOUs...</span>
        </div>
      ) : mous.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800">No MOUs yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Your incubator, co-incubator, and investor MOUs will appear here once added.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Partner</th>
                  <th className="py-3 px-4">Dates</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {mous.map((m) => {
                  const expiringSoon = isExpiringSoon(m.end_date, m.status);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">{m.title}</td>
                      <td className="py-3.5 px-4 capitalize text-slate-600">{m.type}</td>
                      <td className="py-3.5 px-4 text-slate-700">{m.partner_name || '—'}</td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {formatDate(m.start_date)} → {formatDate(m.end_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${getStatusBadge(
                              m.status
                            )}`}
                          >
                            {m.status}
                          </span>
                          {expiringSoon && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              Expiring soon
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {m.signed_file_url ? (
                          <a
                            href={m.signed_file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
