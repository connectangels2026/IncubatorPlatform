'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Trash2, RefreshCw, AlertCircle, Check, Plus, X, Globe, EyeOff } from 'lucide-react';
import Sidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import { supabase } from '@/backend/lib/supabase';

const ENV_FX_RATE = Number(process.env.NEXT_PUBLIC_USD_TO_INR_RATE);
const USD_TO_INR_RATE = Number.isFinite(ENV_FX_RATE) && ENV_FX_RATE > 0 ? ENV_FX_RATE : 83;

const CORE_TIER_KEYS = new Set([
  'free',
  'free_tier',
  'pro',
  'incubator_pro',
  'enterprise',
  'enterprise_cluster',
]);

type TierStatus = 'draft' | 'published' | 'unpublished';

interface Tier {
  id: string;
  tierName: string;
  name: string;
  actualPrice: number;
  discountPercent: number;
  price: number;
  annualPrice: number | null;
  currency: string;
  popular?: boolean;
  status: TierStatus;
  active: boolean;
  maxStartups: string;
  maxMentors: string;
  maxUsers: string;
  description: string;
  featureFlags: Record<string, boolean>;
  tenantCount: number;
  isDraft?: boolean;
}

const KNOWN_FEATURE_LABELS: Record<string, string> = {
  csv_export: 'CSV Export & Reporting',
  mentorship: '1-on-1 Mentorship CRM',
  ai_features: 'AI Evaluation & Matching',
  api_access: 'Dedicated REST API Access',
  reports: 'Cohort & Executive Reports',
  evaluations: 'Application Evaluations',
};

function labelForFeature(key: string): string {
  return (
    KNOWN_FEATURE_LABELS[key] ||
    key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function slugifyFeatureKey(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function calcFinalPrice(actualPrice: number, discountPercent: number): number {
  const safeActual = Number.isFinite(actualPrice) && actualPrice >= 0 ? actualPrice : 0;
  const safeDiscount = Number.isFinite(discountPercent)
    ? Math.min(100, Math.max(0, discountPercent))
    : 0;
  return Math.round(safeActual * (1 - safeDiscount / 100));
}

function formatMoney(amount: number, currency: string): string {
  if (currency === 'USD') return `$${Math.round(amount).toLocaleString('en-US')}`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatConversionHint(price: number, currency: string): string {
  if (price <= 0) return 'Free forever';
  if (currency === 'USD') {
    return `≈ ₹${Math.round(price * USD_TO_INR_RATE).toLocaleString('en-IN')} / mo`;
  }
  return `≈ $${Math.round(price / USD_TO_INR_RATE)} / mo`;
}

function mapRowToTier(row: any): Tier {
  const rawFeatures =
    row?.features && typeof row.features === 'object' && !Array.isArray(row.features)
      ? row.features
      : {};
  const normalizedFeatures: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawFeatures)) {
    normalizedFeatures[k] = Boolean(v);
  }
  const tierKey = String(row?.tier_name || '').toLowerCase();
  const displayName = row?.display_name || row?.tier_name || 'Plan';
  const formatQuota = (v: number | null | undefined) =>
    v === null || v === undefined ? '' : String(v);
  const status: TierStatus =
    row?.status === 'draft' || row?.status === 'published' || row?.status === 'unpublished'
      ? row.status
      : row?.is_active === false
      ? 'unpublished'
      : 'published';
  const monthlyPrice = Number(row?.monthly_price ?? 0);
  const actualPrice =
    row?.actual_price !== null && row?.actual_price !== undefined
      ? Number(row.actual_price)
      : monthlyPrice;
  const discountPercent =
    row?.discount_percent !== null && row?.discount_percent !== undefined
      ? Number(row.discount_percent)
      : 0;

  return {
    id: String(row.id),
    tierName: tierKey,
    name: displayName,
    actualPrice,
    discountPercent,
    price: monthlyPrice,
    annualPrice:
      row?.annual_price === null || row?.annual_price === undefined
        ? null
        : Number(row.annual_price),
    currency: String(row?.currency || 'INR').toUpperCase(),
    popular: tierKey === 'pro' || tierKey === 'incubator_pro',
    status,
    active: status === 'published',
    maxStartups: formatQuota(row?.max_startups),
    maxMentors: formatQuota(row?.max_mentors),
    maxUsers: formatQuota(row?.max_users),
    description: row?.description || '',
    tenantCount: Number(row?.tenant_count ?? 0),
    featureFlags: normalizedFeatures,
  };
}

function StatusBadge({ status }: { status: TierStatus }) {
  if (status === 'published') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
        Published
      </span>
    );
  }
  if (status === 'unpublished') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
        Unpublished
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
      Draft
    </span>
  );
}

export default function SuperAdminPricingPage() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingTier, setEditingTier] = useState<Tier | null>(null);
  const [newFeatureLabel, setNewFeatureLabel] = useState('');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tier | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const { data: { session } } = await supabase.auth.getSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    return headers;
  }, []);

  const fetchTiers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/pricing', { headers, cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to load pricing tiers');
      }
      setTiers((json.data || []).map(mapRowToTier));
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load pricing tiers');
    } finally {
      setIsLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchTiers();
  }, [fetchTiers]);

  useEffect(() => {
    if (!editingTier) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isConfirmOpen) {
        setEditingTier(null);
        setNewFeatureLabel('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingTier, isConfirmOpen]);

  const handleStatusChange = async (tier: Tier, nextStatus: TierStatus) => {
    if (statusUpdatingId) return;
    setStatusUpdatingId(tier.id);
    const prevStatus = tier.status;
    setTiers((prev) =>
      prev.map((t) =>
        t.id === tier.id ? { ...t, status: nextStatus, active: nextStatus === 'published' } : t
      )
    );
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/v1/pricing/${tier.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to update tier status');
      }
      const updated = mapRowToTier({ ...json.data, tenant_count: tier.tenantCount });
      setTiers((prev) => prev.map((t) => (t.id === tier.id ? updated : t)));
      showToast(
        nextStatus === 'published'
          ? `"${tier.name}" published and now live on Incubator Plans.`
          : `"${tier.name}" unpublished.`
      );
    } catch (err: any) {
      setTiers((prev) =>
        prev.map((t) =>
          t.id === tier.id ? { ...t, status: prevStatus, active: prevStatus === 'published' } : t
        )
      );
      showToast(err?.message || 'Failed to update tier status', 'error');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleCreateDraft = () => {
    const draft: Tier = {
      id: `draft-${Date.now()}`,
      tierName: '',
      name: '',
      actualPrice: 999,
      discountPercent: 0,
      price: 999,
      annualPrice: null,
      currency: 'INR',
      status: 'draft',
      active: false,
      maxStartups: '100',
      maxMentors: '25',
      maxUsers: '100',
      description: '',
      tenantCount: 0,
      featureFlags: {
        csv_export: true,
        mentorship: true,
        ai_features: false,
        api_access: false,
        reports: true,
        evaluations: true,
      },
      isDraft: true,
    };
    setNewFeatureLabel('');
    setEditingTier(draft);
  };

  const handleAddFeatureFlag = () => {
    if (!editingTier) return;
    const raw = newFeatureLabel.trim();
    if (!raw) return;
    const key = slugifyFeatureKey(raw);
    if (!key) return;
    if (key in editingTier.featureFlags) {
      showToast(`Feature "${key}" already exists.`, 'error');
      return;
    }
    setEditingTier({
      ...editingTier,
      featureFlags: { ...editingTier.featureFlags, [key]: true },
    });
    setNewFeatureLabel('');
  };

  const handleRemoveFeatureFlag = (key: string) => {
    if (!editingTier) return;
    const next = { ...editingTier.featureFlags };
    delete next[key];
    setEditingTier({ ...editingTier, featureFlags: next });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;
    if (!editingTier.name.trim()) {
      showToast('Tier name is required.', 'error');
      return;
    }
    setIsConfirmOpen(true);
  };

  const confirmAndPublish = async () => {
    if (!editingTier || isSaving) return;
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const computedFinal = calcFinalPrice(editingTier.actualPrice, editingTier.discountPercent);
      const isDraft = Boolean(editingTier.isDraft);
      const payload = {
        ...(isDraft && editingTier.tierName.trim()
          ? { tier_name: editingTier.tierName.trim() }
          : {}),
        display_name: editingTier.name.trim(),
        actual_price: editingTier.actualPrice,
        discount_percent: editingTier.discountPercent,
        monthly_price: computedFinal,
        annual_price:
          editingTier.annualPrice === null || !Number.isFinite(editingTier.annualPrice)
            ? null
            : editingTier.annualPrice,
        currency: editingTier.currency,
        max_startups: editingTier.maxStartups === '' ? null : Number(editingTier.maxStartups),
        max_mentors: editingTier.maxMentors === '' ? null : Number(editingTier.maxMentors),
        max_users: editingTier.maxUsers === '' ? null : Number(editingTier.maxUsers),
        description: editingTier.description,
        status: isDraft ? 'draft' : editingTier.status,
        features: editingTier.featureFlags,
      };

      const res = await fetch(
        isDraft ? '/api/v1/pricing' : `/api/v1/pricing/${editingTier.id}`,
        {
          method: isDraft ? 'POST' : 'PUT',
          headers,
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to save pricing tier');
      }

      const saved = mapRowToTier({
        ...json.data,
        tenant_count: isDraft ? 0 : editingTier.tenantCount,
      });
      setTiers((prev) =>
        isDraft ? [...prev, saved] : prev.map((t) => (t.id === saved.id ? saved : t))
      );
      setIsConfirmOpen(false);
      setEditingTier(null);
      setNewFeatureLabel('');
      showToast(
        isDraft ? `Created "${saved.name}" as Draft.` : `Updated "${saved.name}" tier.`
      );
    } catch (err: any) {
      setIsConfirmOpen(false);
      showToast(err?.message || 'Failed to save pricing tier', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteTier = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/v1/pricing/${deleteTarget.id}`, {
        method: 'DELETE',
        headers,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to delete tier');
      }
      setTiers((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      if (editingTier?.id === deleteTarget.id) setEditingTier(null);
      showToast(`Deleted "${deleteTarget.name}" tier.`);
      setDeleteTarget(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete tier', 'error');
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const drawerFinalPrice = editingTier
    ? calcFinalPrice(editingTier.actualPrice, editingTier.discountPercent)
    : 0;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800 font-sans antialiased">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <SuperAdminTopHeader
          title="Subscriptions & Pricing"
          subtitle="Configure pricing tiers, discounts, startup quotas, feature flags, and publish status."
        />

        <div className="flex-1 flex min-w-0">
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 min-w-0">
            {/* Notice Banner + Create Button */}
            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 border border-amber-200/80 rounded-xl px-4 py-3">
              <div className="text-xs text-amber-900 font-medium flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Price changes apply to new signups only (existing tenants remain grandfathered).</span>
              </div>
              <button
                type="button"
                onClick={handleCreateDraft}
                className="h-9 px-3.5 rounded-lg bg-[#28227A] hover:bg-[#1E1960] text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Custom Tier</span>
              </button>
            </section>

            {/* Error State */}
            {loadError && !isLoading && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchTiers}
                  className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {/* Loading State */}
            {isLoading && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="bg-white rounded-2xl border border-slate-200 p-6 h-80 animate-pulse space-y-4"
                  >
                    <div className="h-6 w-28 bg-slate-200 rounded-full" />
                    <div className="h-9 w-36 bg-slate-200 rounded-lg" />
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="h-10 bg-slate-100 rounded-lg" />
                      <div className="h-10 bg-slate-100 rounded-lg" />
                      <div className="h-10 bg-slate-100 rounded-lg" />
                    </div>
                    <div className="space-y-2 pt-3">
                      <div className="h-4 w-40 bg-slate-100 rounded" />
                      <div className="h-4 w-36 bg-slate-100 rounded" />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Tier Cards Grid */}
            {!isLoading && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch pt-2">
                {tiers.map((tier) => {
                  const isSelectedForEdit = editingTier?.id === tier.id;
                  const liveTier = isSelectedForEdit && editingTier ? editingTier : tier;
                  const isPro = liveTier.popular;
                  const isCore = CORE_TIER_KEYS.has(liveTier.tierName);
                  const displayFinal = calcFinalPrice(liveTier.actualPrice, liveTier.discountPercent);
                  const hasDiscount = liveTier.discountPercent > 0 && liveTier.actualPrice > 0;
                  const isUpdatingStatus = statusUpdatingId === tier.id;
                  const featureEntries = Object.entries(liveTier.featureFlags);

                  return (
                    <div
                      key={tier.id}
                      className={`bg-white rounded-2xl p-6 transition flex flex-col h-full relative shadow-xs ${
                        isSelectedForEdit
                          ? 'border-2 border-[#28227A] ring-2 ring-[#28227A]/20'
                          : isPro
                          ? 'border-2 border-[#28227A]'
                          : 'border border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {isPro && (
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#28227A] text-white text-[10px] font-semibold px-3 py-0.5 rounded-full shadow-xs whitespace-nowrap tracking-wide">
                          Most Popular
                        </div>
                      )}

                      <div className="flex-1 flex flex-col">
                        {/* Top Row: Tier Name & Status */}
                        <div className="flex items-center justify-between gap-2 mb-4">
                          <span
                            className={`text-xs font-semibold px-3 py-1 rounded-full truncate ${
                              liveTier.tierName.includes('enterprise')
                                ? 'bg-purple-50 text-purple-800 border border-purple-200/70'
                                : isPro
                                ? 'bg-indigo-50 text-[#28227A] border border-indigo-200/70'
                                : 'bg-slate-100 text-slate-700 border border-slate-200/70'
                            }`}
                          >
                            {liveTier.name || 'Untitled Tier'}
                          </span>
                          <StatusBadge status={tier.status} />
                        </div>

                        {/* Price & Discount Display */}
                        <div className="my-2">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                              {formatMoney(displayFinal, liveTier.currency)}
                            </span>
                            {hasDiscount && (
                              <>
                                <span className="text-sm text-slate-400 line-through tabular-nums">
                                  {formatMoney(liveTier.actualPrice, liveTier.currency)}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-bold tabular-nums">
                                  -{Math.round(liveTier.discountPercent)}%
                                </span>
                              </>
                            )}
                            <span className="text-xs font-medium text-slate-500">/ month</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 tabular-nums min-h-[16px]">
                            {formatConversionHint(displayFinal, liveTier.currency)}
                          </p>
                        </div>

                        {/* Quota Mini-Grid */}
                        <div className="grid grid-cols-3 gap-1.5 my-4">
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Startups</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">
                              {liveTier.maxStartups === '' ? 'Unlimited' : liveTier.maxStartups}
                            </span>
                          </div>
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Mentors</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">
                              {liveTier.maxMentors === '' ? 'Unlimited' : liveTier.maxMentors}
                            </span>
                          </div>
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Users</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">
                              {liveTier.maxUsers === '' ? 'Unlimited' : liveTier.maxUsers}
                            </span>
                          </div>
                        </div>

                        <div className="mb-3 flex items-center gap-2">
                          <span className="inline-flex items-center px-2.5 py-0.5 bg-[#28227A]/10 text-[#28227A] text-[11px] font-semibold rounded-full">
                            {tier.tenantCount} active {tier.tenantCount === 1 ? 'org' : 'orgs'}
                          </span>
                        </div>

                        {/* Features List */}
                        <div className="mt-2 space-y-2 text-xs flex-1">
                          <p className="font-semibold text-slate-900 text-xs mb-2">
                            Included Features
                          </p>
                          {featureEntries.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">No features configured.</p>
                          ) : (
                            featureEntries.map(([key, included]) => (
                              <div key={key} className="flex items-center gap-2">
                                {included ? (
                                  <Check className="w-3.5 h-3.5 text-[#28227A] shrink-0" />
                                ) : (
                                  <X className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                )}
                                <span
                                  className={
                                    included
                                      ? 'text-slate-700 font-medium'
                                      : 'text-slate-400 line-through decoration-slate-300'
                                  }
                                >
                                  {labelForFeature(key)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-auto pt-5 border-t border-slate-100 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNewFeatureLabel('');
                            setEditingTier(tier);
                          }}
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isSelectedForEdit || isPro
                              ? 'bg-[#28227A] hover:bg-[#1E1960] text-white shadow-xs'
                              : 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-700'
                          }`}
                        >
                          {isSelectedForEdit ? 'Editing...' : 'Edit'}
                        </button>

                        {tier.status === 'published' ? (
                          <button
                            type="button"
                            disabled={isUpdatingStatus}
                            onClick={() => handleStatusChange(tier, 'unpublished')}
                            className="py-2 px-3 rounded-lg text-xs font-semibold border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Unpublish</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isUpdatingStatus}
                            onClick={() => handleStatusChange(tier, 'published')}
                            className="py-2 px-3 rounded-lg text-xs font-semibold bg-[#28227A] hover:bg-[#1E1960] text-white inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </button>
                        )}

                        {!isCore && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tier)}
                            title="Delete custom tier"
                            aria-label={`Delete ${liveTier.name}`}
                            className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </main>

          {/* Right Side Overlay Drawer / Edit Form */}
          {editingTier && (
            <>
              <div
                onClick={() => {
                  setEditingTier(null);
                  setNewFeatureLabel('');
                }}
                className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
              />
              <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col">
                <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 tracking-tight truncate">
                      {editingTier.isDraft ? 'New Custom Tier' : `Edit Tier (${editingTier.name})`}
                    </h2>
                    {!editingTier.isDraft && <StatusBadge status={editingTier.status} />}
                  </div>
                  <button
                    type="button"
                    aria-label="Close drawer"
                    onClick={() => {
                      setEditingTier(null);
                      setNewFeatureLabel('');
                    }}
                    className="text-slate-400 hover:text-slate-700 p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  id="edit-tier-form"
                  onSubmit={handleSaveEdit}
                  className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs"
                >
                  {editingTier.isDraft ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">Tier Name</label>
                        <input
                          type="text"
                          required
                          value={editingTier.name}
                          placeholder="e.g. Growth Plus"
                          onChange={(e) => setEditingTier({ ...editingTier, name: e.target.value })}
                          className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Tier Slug (optional)
                        </label>
                        <input
                          type="text"
                          value={editingTier.tierName}
                          placeholder="auto if blank"
                          onChange={(e) =>
                            setEditingTier({ ...editingTier, tierName: e.target.value })
                          }
                          className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">Tier Name</label>
                      <input
                        type="text"
                        required
                        value={editingTier.name}
                        placeholder="e.g. Growth Plus"
                        onChange={(e) => setEditingTier({ ...editingTier, name: e.target.value })}
                        className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                      />
                    </div>
                  )}

                  {/* Currency & Live Discount Calculator */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">Currency</label>
                      <select
                        value={editingTier.currency}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, currency: e.target.value })
                        }
                        className="w-full h-9 border border-slate-200 rounded-lg px-2.5 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] cursor-pointer"
                      >
                        <option value="INR">INR (₹)</option>
                        <option value="USD">USD ($)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Actual Cost ({editingTier.currency === 'USD' ? '$' : '₹'})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={editingTier.actualPrice}
                          onChange={(e) => {
                            const num = e.target.value === '' ? 0 : Number(e.target.value);
                            const actual = Number.isFinite(num) && num >= 0 ? num : 0;
                            setEditingTier({
                              ...editingTier,
                              actualPrice: actual,
                              price: calcFinalPrice(actual, editingTier.discountPercent),
                            });
                          }}
                          className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Discount (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          value={editingTier.discountPercent}
                          onChange={(e) => {
                            const num = e.target.value === '' ? 0 : Number(e.target.value);
                            const disc = Number.isFinite(num)
                              ? Math.min(100, Math.max(0, num))
                              : 0;
                            setEditingTier({
                              ...editingTier,
                              discountPercent: disc,
                              price: calcFinalPrice(editingTier.actualPrice, disc),
                            });
                          }}
                          className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="h-9 rounded-lg bg-white border border-[#28227A]/20 px-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500">Final Price</span>
                      <span className="text-xs font-bold text-[#28227A] tabular-nums">
                        {editingTier.discountPercent > 0
                          ? `${formatMoney(editingTier.actualPrice, editingTier.currency)} − ${Math.round(editingTier.discountPercent)}% = ${formatMoney(drawerFinalPrice, editingTier.currency)} / mo`
                          : `${formatMoney(drawerFinalPrice, editingTier.currency)} / mo`}
                      </span>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-medium mb-1">
                        Annual / mo (optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={editingTier.annualPrice === null ? '' : editingTier.annualPrice}
                        placeholder="Same as final monthly price"
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setEditingTier({ ...editingTier, annualPrice: null });
                            return;
                          }
                          const num = Number(raw);
                          setEditingTier({
                            ...editingTier,
                            annualPrice: Number.isFinite(num) && num >= 0 ? num : null,
                          });
                        }}
                        className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Quotas */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Startups
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={editingTier.maxStartups}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxStartups: e.target.value })
                        }
                        placeholder="∞"
                        className="w-full h-9 border border-slate-200 rounded-lg px-2.5 text-xs text-center bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Mentors
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={editingTier.maxMentors}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxMentors: e.target.value })
                        }
                        placeholder="∞"
                        className="w-full h-9 border border-slate-200 rounded-lg px-2.5 text-xs text-center bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Users
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={editingTier.maxUsers}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxUsers: e.target.value })
                        }
                        placeholder="∞"
                        className="w-full h-9 border border-slate-200 rounded-lg px-2.5 text-xs text-center bg-white focus:outline-none focus:border-[#28227A] tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Dynamic Feature Flags (Add & Delete) */}
                  <div className="space-y-2.5">
                    <label className="block text-slate-700 font-semibold">Feature Flags</label>

                    <div className="space-y-2">
                      {Object.entries(editingTier.featureFlags).map(([key, enabled]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200/80 bg-white"
                        >
                          <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={(e) =>
                                setEditingTier({
                                  ...editingTier,
                                  featureFlags: {
                                    ...editingTier.featureFlags,
                                    [key]: e.target.checked,
                                  },
                                })
                              }
                              className="rounded border-slate-300 accent-[#28227A] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800 truncate">
                                {labelForFeature(key)}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono truncate">{key}</p>
                            </div>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveFeatureFlag(key)}
                            title={`Delete ${key}`}
                            aria-label={`Delete ${key}`}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newFeatureLabel}
                        onChange={(e) => setNewFeatureLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddFeatureFlag();
                          }
                        }}
                        placeholder="Add custom feature (e.g. White Label)"
                        className="flex-1 min-w-0 h-9 border border-slate-200 rounded-lg px-3 text-xs bg-white focus:outline-none focus:border-[#28227A]"
                      />
                      <button
                        type="button"
                        onClick={handleAddFeatureFlag}
                        className="h-9 px-3 rounded-lg border border-[#28227A]/30 bg-[#28227A]/10 hover:bg-[#28227A] hover:text-white text-[#28227A] font-semibold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">
                      Plan Description
                    </label>
                    <textarea
                      rows={3}
                      value={editingTier.description}
                      onChange={(e) =>
                        setEditingTier({ ...editingTier, description: e.target.value })
                      }
                      className="w-full border border-slate-200 rounded-lg p-2.5 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                    />
                  </div>

                  <div className="bg-[#28227A]/5 border border-[#28227A]/20 rounded-xl p-3 text-[11px] text-slate-600 leading-relaxed">
                    <span className="font-semibold text-[#28227A]">Notice:</span>{' '}
                    {editingTier.isDraft
                      ? 'New custom tiers are saved as Draft until you click Publish.'
                      : 'Changes are saved to the database and apply to future subscriptions.'}
                  </div>
                </form>

                {/* Drawer Footer */}
                <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-2">
                  {!editingTier.isDraft && !CORE_TIER_KEYS.has(editingTier.tierName) ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(editingTier)}
                      className="px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTier(null);
                        setNewFeatureLabel('');
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                    >
                      {editingTier.isDraft ? 'Discard' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      form="edit-tier-form"
                      className="px-4 py-2 bg-[#28227A] hover:bg-[#1E1960] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
                    >
                      {editingTier.isDraft ? 'Create Tier' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </aside>
            </>
          )}
        </div>
      </div>

      {/* Save/Create Confirmation Modal */}
      {isConfirmOpen && editingTier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-xs">
            <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm mb-3">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>
                {editingTier.isDraft ? 'Confirm New Custom Tier (Draft)' : 'Confirm Pricing & Quota Updates'}
              </span>
            </div>

            <div className="space-y-1.5 text-slate-600 leading-relaxed bg-amber-50/60 p-3.5 rounded-xl border border-amber-200/80 mb-4">
              <p className="font-semibold text-amber-900">
                {editingTier.isDraft
                  ? `Create "${editingTier.name}" as Draft?`
                  : `Save updates to "${editingTier.name}"?`}
              </p>
              <p>
                • Final Price:{' '}
                <strong>{formatMoney(drawerFinalPrice, editingTier.currency)} / mo</strong>
                {editingTier.discountPercent > 0
                  ? ` (${formatMoney(editingTier.actualPrice, editingTier.currency)} − ${Math.round(editingTier.discountPercent)}%)`
                  : ''}
              </p>
              <p>
                {editingTier.isDraft
                  ? '• Draft tiers stay hidden from Incubator Plans until you click Publish.'
                  : '• Existing organizations remain grandfathered at their current rate.'}
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsConfirmOpen(false)}
                className="px-3.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={confirmAndPublish}
                className="px-4 py-1.5 bg-[#28227A] hover:bg-[#1E1960] text-white font-semibold rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isSaving
                  ? 'Saving...'
                  : editingTier.isDraft
                  ? 'Save as Draft'
                  : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 text-xs space-y-4">
            <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>Delete Pricing Tier</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Delete custom tier{' '}
              <strong className="text-slate-900">&ldquo;{deleteTarget.name}&rdquo;</strong>? This
              removes it permanently if no active organizations are subscribed to it.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteTier}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Tier'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
