'use client';

import React, { useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { supabase } from '@/backend/lib/supabase';

interface CoIncubationMouButtonProps {
  collabId: string;
  mouUrl?: string | null;
  showNoMou?: boolean;
  onError?: (message: string) => void;
}

export function CoIncubationMouButton({
  collabId,
  mouUrl,
  showNoMou = false,
  onError,
}: CoIncubationMouButtonProps) {
  const [opening, setOpening] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const notifyError = (msg: string) => {
    if (onError) {
      onError(msg);
    } else {
      setLocalError(msg);
      setTimeout(() => setLocalError(null), 3500);
    }
  };

  if (!mouUrl) {
    if (!showNoMou) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-400 border border-slate-200 select-none">
        <FileText className="w-3 h-3" />
        <span>No MOU</span>
      </span>
    );
  }

  const handleOpen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (opening) return;
    setOpening(true);
    try {
      const orgId = typeof window !== 'undefined' ? localStorage.getItem('org_id') : null;
      const res = await apiClient
        .get('/mous', {
          params: { collab_id: collabId },
          headers: orgId ? { 'x-org-id': orgId } : undefined,
        })
        .catch(() => null);

      const mouRow = res?.data?.data?.[0];
      const signedFromApi =
        mouRow?.signed_file_url ||
        mouRow?.file_url ||
        mouRow?.signed_document_url ||
        mouRow?.document_url;
      if (signedFromApi) {
        window.open(signedFromApi, '_blank', 'noreferrer');
        return;
      }

      if (mouUrl.startsWith('http://') || mouUrl.startsWith('https://')) {
        window.open(mouUrl, '_blank', 'noreferrer');
        return;
      }

      const { data, error } = await supabase.storage
        .from('mous')
        .createSignedUrl(mouUrl, 3600);
      if (error || !data?.signedUrl) {
        notifyError(error?.message || 'MOU file not found');
        return;
      }
      window.open(data.signedUrl, '_blank', 'noreferrer');
    } catch (err: any) {
      notifyError(err?.response?.data?.error || err?.message || 'MOU file not found');
    } finally {
      setOpening(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={opening}
        title="View Co-Incubation MOU"
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer disabled:opacity-60"
      >
        {opening ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <FileText className="w-3 h-3" />
        )}
        <span>View MOU</span>
      </button>
      {localError && (
        <div className="fixed top-5 right-5 z-[100] px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold shadow-lg">
          {localError}
        </div>
      )}
    </>
  );
}
