'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Trash2, RefreshCw, AlertCircle, Check, Plus, X } from 'lucide-react';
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

interface FeatureFlags {
  csv_export: boolean;
  mentorship: boolean;
  ai_features: boolean;
  api_access: boolean;
  reports: boolean;
  evaluations: boolean;
}

interface Tier {
  id: string;
  tierName: string;
  name: string;
  price: number;
  annualPrice: number | null;
  currency: string;
  popular?: boolean;
  active: boolean;
  maxStartups: string;
  maxMentors: string;
  maxUsers: string;
  description: string;
  featureFlags: FeatureFlags;
  tenantCount: number;
  isDraft?: boolean;
}

const FEATURE_META: { key: keyof FeatureFlags; label: string }[] = [
  { key: 'csv_export', label: 'CSV Export & Reporting' },
  { key: 'mentorship', label: '1-on-1 Mentorship CRM' },
  { key: 'ai_features', label: 'AI Evaluation & Matching' },
  { key: 'api_access', label: 'Dedicated REST API Access' },
  { key: 'reports', label: 'Cohort & Executive Reports' },
  { key: 'evaluations', label: 'Application Evaluations' },
];

function mapRowToTier(row: any): Tier {
  const rawFeatures =
    row?.features && typeof row.features === 'object' && !Array.isArray(row.features)
      ? row.features
      : {};
  const tierKey = String(row?.tier_name || '').toLowerCase();
  const displayName = row?.display_name || row?.tier_name || 'Plan';
  const formatQuota = (v: number | null | undefined) =>
    v === null || v === undefined ? 'Unlimited' : String(v);

  return {
    id: String(row.id),
    tierName: tierKey,
    name: displayName,
    price: Number(row?.monthly_price ?? 0),
    annualPrice:
      row?.annual_price === null || row?.annual_price === undefined
        ? null
        : Number(row.annual_price),
    currency: String(row?.currency || 'INR').toUpperCase(),
    popular: tierKey === 'pro' || tierKey === 'incubator_pro',
    active: row?.is_active !== false,
    maxStartups: formatQuota(row?.max_startups),
    maxMentors: formatQuota(row?.max_mentors),
    maxUsers: formatQuota(row?.max_users),
    description: row?.description || '',
    tenantCount: Number(row?.tenant_count ?? 0),
    featureFlags: {
      csv_export: Boolean(rawFeatures.csv_export),
      mentorship: Boolean(rawFeatures.mentorship),
      ai_features: Boolean(rawFeatures.ai_features),
      api_access: Boolean(rawFeatures.api_access),
      reports: Boolean(rawFeatures.reports),
      evaluations: Boolean(rawFeatures.evaluations),
    },
  };
}

function formatPriceDisplay(price: number, currency: string) {
  if (price === 0) return { primary: '₹0', secondary: '$0' };
  if (currency === 'INR') {
    return {
      primary: `₹${Math.round(price).toLocaleString('en-IN')}`,
      secondary: `$${Math.round(price / USD_TO_INR_RATE)}`,
    };
  }
  return {
    primary: `₹${Math.round(price * USD_TO_INR_RATE).toLocaleString('en-IN')}`,
    secondary: `$${price}`,
  };
}

function formatInrHint(price: number, currency: string) {
  if (currency === 'INR') {
    return `≈ $${Math.round(price / USD_TO_INR_RATE)} / mo`;
  }
  return `≈ ₹${Math.round(price * USD_TO_INR_RATE).toLocaleString('en-IN')} / mo`;
}

export default function SuperAdminPricingPage() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingTier, setEditingTier] = useState<Tier | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tier | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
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
      const res = await fetch('/api/v1/pricing', { headers });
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
      if (e.key === 'Escape' && !isConfirmOpen) setEditingTier(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingTier, isConfirmOpen]);

  const handleToggleTier = async (tier: Tier) => {
    const nextActive = !tier.active;
    setTiers((prev) =>
      prev.map((t) => (t.id === tier.id ? { ...t, active: nextActive } : t))
    );
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/v1/pricing/${tier.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ is_active: nextActive }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to update tier status');
      }
      showToast(`"${tier.name}" ${nextActive ? 'activated' : 'disabled'}.`);
    } catch (err: any) {
      setTiers((prev) =>
        prev.map((t) => (t.id === tier.id ? { ...t, active: tier.active } : t))
      );
      showToast(err?.message || 'Failed to update tier status', 'error');
    }
  };

  const handleCreateDraft = () => {
    const draft: Tier = {
      id: `draft-${Date.now()}`,
      tierName: '',
      name: 'Custom Tier',
      price: 799,
      annualPrice: null,
      currency: 'INR',
      active: true,
      maxStartups: '250',
      maxMentors: '50',
      maxUsers: '100',
      description: 'Special customized cohort tier for accelerators.',
      tenantCount: 0,
      featureFlags: {
        csv_export: true,
        mentorship: true,
        ai_features: false,
        api_access: true,
        reports: true,
        evaluations: true,
      },
      isDraft: true,
    };
    setEditingTier(draft);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;
    setIsConfirmOpen(true);
  };

  const confirmAndPublish = async () => {
    if (!editingTier || isSaving) return;
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const payload = {
        ...(editingTier.isDraft && editingTier.tierName.trim()
          ? { tier_name: editingTier.tierName.trim() }
          : {}),
        display_name: editingTier.name.trim(),
        monthly_price: Number.isFinite(editingTier.price) ? editingTier.price : 0,
        annual_price:
          editingTier.annualPrice === null || !Number.isFinite(editingTier.annualPrice)
            ? null
            : editingTier.annualPrice,
        currency: editingTier.currency,
        max_startups: editingTier.maxStartups,
        max_mentors: editingTier.maxMentors,
        max_users: editingTier.maxUsers,
        description: editingTier.description,
        is_active: editingTier.active,
        features: editingTier.featureFlags,
      };

      const isDraft = Boolean(editingTier.isDraft);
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

      const saved = mapRowToTier(json.data);
      setTiers((prev) =>
        isDraft ? [...prev, saved] : prev.map((t) => (t.id === saved.id ? saved : t))
      );
      setIsConfirmOpen(false);
      setEditingTier(null);
      showToast(isDraft ? `Created "${saved.name}" tier.` : `Updated "${saved.name}" tier.`);
    } catch (err: any) {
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
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800 font-sans antialiased">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <SuperAdminTopHeader
          title="Subscriptions & Pricing"
          subtitle="Configure pricing tiers, startup quotas, feature gates, and plan availability."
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
              <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="bg-white rounded-2xl border border-slate-200 p-6 h-80 animate-pulse space-y-4"
                  >
                    <div className="h-6 w-28 bg-slate-200 rounded-full" />
                    <div className="h-9 w-36 bg-slate-200 rounded-lg" />
                    <div className="flex gap-2">
                      <div className="h-6 w-24 bg-slate-100 rounded-lg" />
                      <div className="h-6 w-24 bg-slate-100 rounded-lg" />
                    </div>
                    <div className="space-y-2 pt-4">
                      <div className="h-4 w-40 bg-slate-100 rounded" />
                      <div className="h-4 w-36 bg-slate-100 rounded" />
                      <div className="h-4 w-32 bg-slate-100 rounded" />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Tier Cards Grid */}
            {!isLoading && (
              <section
                className={`grid grid-cols-1 ${
                  editingTier ? 'md:grid-cols-2' : 'md:grid-cols-3'
                } gap-6 items-stretch pt-2`}
              >
                {tiers.map((tier) => {
                  const isSelectedForEdit = editingTier?.id === tier.id;
                  const liveTier = isSelectedForEdit && editingTier ? editingTier : tier;
                  const isPro = liveTier.popular;
                  const isCore = CORE_TIER_KEYS.has(liveTier.tierName);
                  const priceLabel = formatPriceDisplay(liveTier.price, liveTier.currency);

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
                        {/* Top Row: Title Badge & Switch */}
                        <div className="flex items-center justify-between gap-2 mb-4">
                          <span
                            className={`text-xs font-semibold px-3 py-1 rounded-full ${
                              liveTier.tierName.includes('enterprise')
                                ? 'bg-purple-50 text-purple-800 border border-purple-200/70'
                                : isPro
                                ? 'bg-indigo-50 text-[#28227A] border border-indigo-200/70'
                                : 'bg-slate-100 text-slate-700 border border-slate-200/70'
                            }`}
                          >
                            {liveTier.name}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleToggleTier(tier)}
                            aria-label={`Toggle ${liveTier.name} active status`}
                            title={tier.active ? 'Active — click to disable' : 'Disabled — click to enable'}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] ${
                              tier.active ? 'bg-[#28227A]' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                                tier.active ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        {/* Price */}
                        <div className="my-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                              {liveTier.currency === 'USD' ? priceLabel.secondary : priceLabel.primary}
                            </span>
                            <span className="text-xs font-medium text-slate-500">/ month</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 tabular-nums min-h-[16px]">
                            {liveTier.price > 0
                              ? formatInrHint(liveTier.price, liveTier.currency)
                              : 'Free forever'}
                          </p>
                        </div>

                        {/* Quota Mini-Grid */}
                        <div className="grid grid-cols-3 gap-1.5 my-4">
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Startups</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">{liveTier.maxStartups}</span>
                          </div>
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Mentors</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">{liveTier.maxMentors}</span>
                          </div>
                          <div className="px-2 py-1.5 bg-slate-50 text-center rounded-lg border border-slate-200/80">
                            <span className="block text-[10px] text-slate-400 leading-tight">Users</span>
                            <span className="block text-xs font-semibold text-slate-800 tabular-nums mt-0.5">{liveTier.maxUsers}</span>
                          </div>
                        </div>
                        <div className="mb-3">
                          <span className="inline-flex items-center px-2.5 py-0.5 bg-indigo-50 text-[#28227A] text-[11px] font-semibold rounded-full border border-indigo-200/70">
                            {tier.tenantCount} active {tier.tenantCount === 1 ? 'org' : 'orgs'}
                          </span>
                        </div>

                        {/* Features List (synced directly from featureFlags) */}
                        <div className="mt-2 space-y-2.5 text-xs flex-1">
                          <p className="font-semibold text-slate-900 text-xs mb-2">
                            Included Features
                          </p>
                          {FEATURE_META.map(({ key, label }) => {
                            const included = Boolean(liveTier.featureFlags[key]);
                            return (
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
                                  {label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-auto pt-5 border-t border-slate-100 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTier(tier)}
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isSelectedForEdit || isPro
                              ? 'bg-[#28227A] hover:bg-[#1E1960] text-white shadow-xs'
                              : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-700'
                          }`}
                        >
                          {isSelectedForEdit ? 'Editing...' : 'Edit Tier Settings'}
                        </button>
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

          {/* Right Side Drawer / Edit Form */}
          {editingTier && (
            <>
              <div
                onClick={() => setEditingTier(null)}
                className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs lg:hidden"
              />
              <aside className="fixed inset-y-0 right-0 z-50 lg:sticky lg:top-16 lg:z-20 w-full max-w-[360px] h-screen lg:h-[calc(100vh-4rem)] bg-white border-l border-slate-200 flex flex-col shrink-0 shadow-lg overflow-hidden">
                <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                  <h2 className="text-sm font-semibold text-slate-900 tracking-tight truncate">
                    {editingTier.isDraft ? 'New Custom Tier' : `Edit Tier (${editingTier.name})`}
                  </h2>
                  <button
                    type="button"
                    aria-label="Close drawer"
                    onClick={() => setEditingTier(null)}
                    className="text-slate-400 hover:text-slate-700 p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  id="edit-tier-form"
                  onSubmit={handleSaveEdit}
                  className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs"
                >
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">
                      Tier Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editingTier.name}
                      onChange={(e) =>
                        setEditingTier({ ...editingTier, name: e.target.value })
                      }
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                    />
                  </div>

                  {editingTier.isDraft && (
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">
                        Tier Slug (optional)
                      </label>
                      <input
                        type="text"
                        value={editingTier.tierName}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, tierName: e.target.value })
                        }
                        placeholder="e.g. growth_plus"
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-700 font-medium mb-1">
                        Currency
                      </label>
                      <select
                        value={editingTier.currency}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, currency: e.target.value })
                        }
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] cursor-pointer"
                      >
                        <option value="INR">INR (₹)</option>
                        <option value="USD">USD ($)</option>
                      </select>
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
                        placeholder="Same as monthly"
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
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-slate-700 font-medium">
                        Monthly Price ({editingTier.currency})
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatInrHint(editingTier.price, editingTier.currency)}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={editingTier.price}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = raw === '' ? 0 : Number(raw);
                        setEditingTier({
                          ...editingTier,
                          price: Number.isFinite(num) && num >= 0 ? num : 0,
                        });
                      }}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#28227A] focus:ring-2 focus:ring-[#28227A]/15 tabular-nums"
                    />
                  </div>

                  {/* Quotas */}
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Startups
                      </label>
                      <input
                        type="text"
                        value={editingTier.maxStartups}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxStartups: e.target.value })
                        }
                        placeholder="Unlimited"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-center bg-white focus:outline-none focus:border-[#28227A]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Mentors
                      </label>
                      <input
                        type="text"
                        value={editingTier.maxMentors}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxMentors: e.target.value })
                        }
                        placeholder="Unlimited"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-center bg-white focus:outline-none focus:border-[#28227A]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-medium mb-1 truncate">
                        Max Users
                      </label>
                      <input
                        type="text"
                        value={editingTier.maxUsers}
                        onChange={(e) =>
                          setEditingTier({ ...editingTier, maxUsers: e.target.value })
                        }
                        placeholder="Unlimited"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-center bg-white focus:outline-none focus:border-[#28227A]"
                      />
                    </div>
                  </div>

                  {/* Feature Flags */}
                  <div className="pt-2">
                    <label className="block text-slate-700 font-semibold mb-2">
                      Feature Flags
                    </label>
                    <div className="space-y-2.5 text-slate-700">
                      {FEATURE_META.map(({ key, label }) => (
                        <label key={key} className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingTier.featureFlags[key]}
                            onChange={(e) =>
                              setEditingTier({
                                ...editingTier,
                                featureFlags: {
                                  ...editingTier.featureFlags,
                                  [key]: e.target.checked,
                                },
                              })
                            }
                            className="rounded border-slate-300 accent-[#28227A] mt-0.5 cursor-pointer"
                          />
                          <div className="flex-1">
                            <p className="font-medium text-slate-800">{label}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{key}</p>
                          </div>
                        </label>
                      ))}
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

                  <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3 text-[11px] text-slate-600 leading-relaxed">
                    <span className="font-semibold text-[#28227A]">Notice:</span> Changes are
                    saved to the database and apply to future subscriptions.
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
                      onClick={() => setEditingTier(null)}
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
                {editingTier.isDraft ? 'Confirm New Pricing Tier' : 'Confirm Pricing & Quota Updates'}
              </span>
            </div>

            <div className="space-y-2 text-slate-600 leading-relaxed bg-amber-50/60 p-3.5 rounded-xl border border-amber-200/80 mb-4">
              <p className="font-semibold text-amber-900">
                {editingTier.isDraft
                  ? `Create "${editingTier.name}"?`
                  : `Save updates to "${editingTier.name}"?`}
              </p>
              <p>
                • Price ({editingTier.currency} {editingTier.price}/mo) applies to{' '}
                <strong>new signups</strong> only.
              </p>
              <p>• Existing organizations remain grandfathered at their current rate.</p>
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
                  ? 'Confirm & Create'
                  : 'Confirm & Publish'}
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
              Delete custom tier <strong className="text-slate-900">&ldquo;{deleteTarget.name}&rdquo;</strong>?
              This removes it from the database.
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
          className={`fixed bottom-6 right-6 z-50 text-xs font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-white" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
