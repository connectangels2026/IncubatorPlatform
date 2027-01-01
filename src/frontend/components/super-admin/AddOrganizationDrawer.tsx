'use client';

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Loader2, Building2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import LogoUploadField from '@/frontend/components/shared/LogoUploadField';

const addOrgSchema = z
  .object({
    name: z.string().trim().min(2, 'Organization name must be at least 2 characters'),
    org_type: z.enum(['Incubator', 'Accelerator']),
    website: z.string().trim().optional(),
    admin_name: z.string().trim().min(2, 'Admin full name is required'),
    admin_email: z.string().trim().email('Enter a valid admin email address'),
    phone: z.string().trim().optional(),
    address: z.string().trim().optional(),
    tier: z.string().min(1, 'Please select a tier'),
    trial_days: z.coerce.number().int().min(0, 'Must be 0 or more').max(365, 'Max 365 days').optional(),
    billing_email: z
      .string()
      .trim()
      .email('Enter a valid billing email')
      .optional()
      .or(z.literal('')),
    status: z.enum(['Active', 'Suspended']),
  })
  .superRefine((data, ctx) => {
    const isFree = data.tier.toLowerCase().includes('free');
    if (isFree && (data.trial_days === undefined || Number.isNaN(data.trial_days) || data.trial_days < 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['trial_days'],
        message: 'Trial days is required for Free Tier',
      });
    }
  });

type AddOrgFormValues = z.infer<typeof addOrgSchema>;

export interface PricingTierOption {
  tier_name: string;
  display_name?: string;
  monthly_price?: number;
}

interface AddOrganizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  pricingTiers: PricingTierOption[];
  onCreated: (result: {
    id: string;
    name: string;
    credentials: { email: string; password: string };
  }) => void;
}

export default function AddOrganizationDrawer({
  isOpen,
  onClose,
  pricingTiers,
  onCreated,
}: AddOrganizationDrawerProps) {
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddOrgFormValues>({
    resolver: zodResolver(addOrgSchema) as any,
    defaultValues: {
      name: '',
      org_type: 'Incubator',
      website: '',
      admin_name: '',
      admin_email: '',
      phone: '',
      address: '',
      tier: 'pro',
      trial_days: 14,
      billing_email: '',
      status: 'Active',
    },
  });

  const watchedTier = watch('tier') || '';
  const isFreeTier = watchedTier.toLowerCase().includes('free');

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const tierOptions =
    pricingTiers.length > 0
      ? pricingTiers.map((t) => ({
          ...t,
          display_name:
            t.tier_name.toLowerCase() === 'free' ? 'Free Tier' : t.display_name || t.tier_name,
        }))
      : [
          { tier_name: 'free', display_name: 'Free Tier', monthly_price: 0 },
          { tier_name: 'pro', display_name: 'Incubator Pro', monthly_price: 499 },
          { tier_name: 'enterprise', display_name: 'Enterprise Cluster', monthly_price: 1299 },
        ];

  const onSubmit = async (values: AddOrgFormValues) => {
    setSubmitError(null);
    try {
      let uploadedLogoUrl = '';
      if (logoFile) {
        const ext = logoFile.name.split('.').pop() || 'png';
        const filePath = `logos/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('org-logos')
          .upload(filePath, logoFile, { upsert: true });
        if (upErr) {
          throw new Error(`Logo upload failed: ${upErr.message}`);
        }
        const { data: pub } = supabase.storage.from('org-logos').getPublicUrl(filePath);
        uploadedLogoUrl = pub?.publicUrl || '';
      }

      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch('/api/v1/super-admin/organizations', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...values,
          trial_days: isFreeTier ? (values.trial_days ?? 14) : 0,
          logo_url: uploadedLogoUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to create organization');
      }

      reset();
      setLogoFile(null);
      setLogoPreview(null);
      onCreated({
        id: json.id,
        name: values.name,
        credentials: json.credentials,
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to create organization');
    }
  };

  return (
    <div
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add Organization"
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-[540px] h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
      >
        {/* Sticky Header */}
        <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#28227A]/10 text-[#28227A] flex items-center justify-center border border-[#28227A]/30">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Add Organization</h2>
              <p className="text-[11px] text-slate-400">
                Provision tenant workspace, admin login, and subscription
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          id="add-org-form"
          onSubmit={handleSubmit(onSubmit)}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs"
        >
          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {submitError}
            </div>
          )}

          {/* Organization Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Organization Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                {...register('name')}
                placeholder="e.g. Growth Accelerate"
                className={`w-full px-3 py-2 rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-1 ${
                  errors.name ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-[#28227A]/20'
                }`}
              />
              {errors.name && <p className="text-[11px] text-rose-600 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Type</label>
              <select
                {...register('org_type')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              >
                <option value="Incubator">Incubator</option>
                <option value="Accelerator">Accelerator</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Website</label>
              <input
                type="text"
                {...register('website')}
                placeholder="https://example.org"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <LogoUploadField
                previewUrl={logoPreview}
                fileName={logoFile?.name}
                onSelectFile={(f, prev) => {
                  setLogoFile(f);
                  setLogoPreview(prev);
                }}
              />
            </div>
          </div>

          {/* Admin Details */}
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Admin Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                {...register('admin_name')}
                placeholder="e.g. Ananya Rao"
                className={`w-full px-3 py-2 rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-1 ${
                  errors.admin_name ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-[#28227A]/20'
                }`}
              />
              {errors.admin_name && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.admin_name.message}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Admin Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                {...register('admin_email')}
                placeholder="admin@incubator.org"
                className={`w-full px-3 py-2 rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-1 ${
                  errors.admin_email ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-[#28227A]/20'
                }`}
              />
              {errors.admin_email && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.admin_email.message}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                {...register('phone')}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Address</label>
              <input
                type="text"
                {...register('address')}
                placeholder="City, State"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              />
            </div>
          </div>

          {/* Subscription & Billing */}
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Subscription Tier <span className="text-rose-500">*</span>
              </label>
              <select
                {...register('tier')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              >
                {tierOptions.map((t) => (
                  <option key={t.tier_name} value={t.tier_name}>
                    {t.display_name || t.tier_name}
                  </option>
                ))}
              </select>
              {errors.tier && <p className="text-[11px] text-rose-600 mt-1">{errors.tier.message}</p>}
            </div>

            {isFreeTier && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trial Days</label>
                <input
                  type="number"
                  {...register('trial_days')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20 tabular-nums"
                />
                {errors.trial_days && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.trial_days.message}</p>
                )}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Billing Email</label>
              <input
                type="email"
                {...register('billing_email')}
                placeholder="Defaults to admin email"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              />
              {errors.billing_email && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.billing_email.message}</p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#28227A]/20"
              >
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-org-form"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-[#28227A] hover:bg-[#1E1960] disabled:opacity-60 text-white text-xs font-semibold shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSubmitting ? 'Creating...' : 'Create Organization'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
