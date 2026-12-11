'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  Upload,
  User,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import Logo from '@/frontend/components/ui/Logo';

const SECTORS = [
  'FinTech',
  'HealthTech',
  'SaaS',
  'AI / ML',
  'EdTech',
  'CleanTech',
  'E-Commerce',
  'DeepTech',
  'AgriTech',
  'Biotech',
];

const STAGES = ['Pre-seed', 'Seed', 'Series A+'];
const INVESTOR_TYPES = ['Angel', 'VC', 'Firm', 'Corporate'];
const INVESTMENT_TYPES = ['Equity', 'Convertible', 'Debt'];

interface OnboardingForm {
  full_name: string;
  phone: string;
  city: string;
  country: string;
  profile_photo_url: string;
  linkedin_url: string;
  investor_type: string;
  organization_name: string;
  designation: string;
  website: string;
  years_active: string;
  bio: string;
  sectors: string[];
  stages: string[];
  ticket_size_min: string;
  ticket_size_max: string;
  preferred_geography: string;
  investment_type: string;
  past_investments_count: string;
  notable_portfolio: string;
  proof_document_url: string;
  accepted_terms: boolean;
}

const INITIAL_FORM: OnboardingForm = {
  full_name: '',
  phone: '',
  city: '',
  country: '',
  profile_photo_url: '',
  linkedin_url: '',
  investor_type: 'Angel',
  organization_name: '',
  designation: '',
  website: '',
  years_active: '',
  bio: '',
  sectors: [],
  stages: [],
  ticket_size_min: '',
  ticket_size_max: '',
  preferred_geography: '',
  investment_type: 'Equity',
  past_investments_count: '',
  notable_portfolio: '',
  proof_document_url: '',
  accepted_terms: false,
};

const STEP_LABELS = [
  'Personal Info',
  'Organization Info',
  'Investment Preferences',
  'Experience & Verification',
];

export default function InvestorOnboardingPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<OnboardingForm>(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace('/login');
          return;
        }
        if (!active) return;
        setUserId(session.user.id);

        const { data: existing, error: fetchErr } = await supabase
          .from('investor_profiles')
          .select('*')
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (!active) return;
        if (fetchErr) {
          setError(fetchErr.message);
        } else if (existing) {
          if (['approved', 'active', 'pending'].includes(existing.status)) {
            router.replace(`/investor/${existing.id}/dashboard`);
            return;
          }
          setForm({
            full_name: existing.full_name || session.user.user_metadata?.full_name || '',
            phone: existing.phone || '',
            city: existing.city || '',
            country: existing.country || '',
            profile_photo_url: existing.profile_photo_url || '',
            linkedin_url: existing.linkedin_url || '',
            investor_type: existing.investor_type || 'Angel',
            organization_name: existing.organization_name || '',
            designation: existing.designation || '',
            website: existing.website || '',
            years_active:
              existing.years_active !== null && existing.years_active !== undefined
                ? String(existing.years_active)
                : '',
            bio: existing.bio || '',
            sectors: Array.isArray(existing.sectors) ? existing.sectors : [],
            stages: Array.isArray(existing.stages) ? existing.stages : [],
            ticket_size_min:
              existing.ticket_size_min !== null && existing.ticket_size_min !== undefined
                ? String(existing.ticket_size_min)
                : '',
            ticket_size_max:
              existing.ticket_size_max !== null && existing.ticket_size_max !== undefined
                ? String(existing.ticket_size_max)
                : '',
            preferred_geography: existing.preferred_geography || '',
            investment_type: existing.investment_type || 'Equity',
            past_investments_count:
              existing.past_investments_count !== null &&
              existing.past_investments_count !== undefined
                ? String(existing.past_investments_count)
                : '',
            notable_portfolio: existing.notable_portfolio || '',
            proof_document_url: existing.proof_document_url || '',
            accepted_terms: Boolean(existing.accepted_terms),
          });
          if (existing.current_step >= 1 && existing.current_step <= 4) {
            setStep(existing.current_step);
          }
        } else {
          setForm((prev) => ({
            ...prev,
            full_name: session.user.user_metadata?.full_name || '',
          }));
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load onboarding');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [router]);

  const updateField = <K extends keyof OnboardingForm>(key: K, value: OnboardingForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  };

  const toggleArrayItem = (key: 'sectors' | 'stages', item: string) => {
    setForm((prev) => {
      const exists = prev[key].includes(item);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((x) => x !== item) : [...prev[key], item],
      };
    });
    if (error) setError(null);
  };

  const uploadFile = async (file: File, folder: 'photo' | 'proof') => {
    if (!userId) return;
    const setBusy = folder === 'photo' ? setUploadingPhoto : setUploadingProof;
    setBusy(true);
    setError(null);
    try {
      const ext = file.name.split('.').pop() || 'bin';
      const path = `${userId}/${folder}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('investor-docs')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      if (folder === 'photo') {
        updateField('profile_photo_url', path);
      } else {
        updateField('proof_document_url', path);
      }
    } catch (err: any) {
      setError(err?.message || 'File upload failed');
    } finally {
      setBusy(false);
    }
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (form.full_name.trim().length < 2) return 'Full name is required.';
      if (!form.phone.trim()) return 'Phone number is required.';
      if (!form.city.trim()) return 'City is required.';
      if (!form.country.trim()) return 'Country is required.';
      if (!form.linkedin_url.trim()) return 'LinkedIn URL is required.';
    } else if (s === 2) {
      if (!form.investor_type) return 'Investor type is required.';
      if (!form.organization_name.trim()) return 'Organization name is required.';
      if (!form.designation.trim()) return 'Designation is required.';
      if (form.years_active === '' || Number(form.years_active) < 0)
        return 'Years active is required.';
      if (form.bio.trim().length < 10) return 'Please enter a short bio (at least 10 characters).';
    } else if (s === 3) {
      if (form.sectors.length === 0) return 'Select at least one sector.';
      if (form.stages.length === 0) return 'Select at least one stage.';
      if (!form.ticket_size_min || Number(form.ticket_size_min) <= 0)
        return 'Enter a valid minimum ticket size.';
      if (
        !form.ticket_size_max ||
        Number(form.ticket_size_max) < Number(form.ticket_size_min)
      )
        return 'Maximum ticket size must be greater than or equal to minimum.';
      if (!form.preferred_geography.trim()) return 'Preferred geography is required.';
      if (!form.investment_type) return 'Investment type is required.';
    } else if (s === 4) {
      if (form.past_investments_count === '' || Number(form.past_investments_count) < 0)
        return 'Past investments count is required.';
      if (!form.notable_portfolio.trim()) return 'Notable portfolio companies are required.';
      if (!form.proof_document_url) return 'Please upload a verification/proof document.';
      if (!form.accepted_terms) return 'You must accept the terms to submit.';
    }
    return null;
  };

  const saveDraft = async (nextStep: number, finalSubmit = false) => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        user_id: userId,
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        profile_photo_url: form.profile_photo_url || null,
        linkedin_url: form.linkedin_url.trim(),
        investor_type: form.investor_type,
        organization_name: form.organization_name.trim(),
        designation: form.designation.trim(),
        website: form.website.trim() || null,
        years_active: form.years_active !== '' ? Number(form.years_active) : null,
        bio: form.bio.trim(),
        sectors: form.sectors,
        stages: form.stages,
        ticket_size_min: form.ticket_size_min !== '' ? Number(form.ticket_size_min) : null,
        ticket_size_max: form.ticket_size_max !== '' ? Number(form.ticket_size_max) : null,
        preferred_geography: form.preferred_geography.trim(),
        investment_type: form.investment_type,
        past_investments_count:
          form.past_investments_count !== '' ? Number(form.past_investments_count) : null,
        notable_portfolio: form.notable_portfolio.trim(),
        proof_document_url: form.proof_document_url || null,
        accepted_terms: form.accepted_terms,
        current_step: nextStep,
        status: finalSubmit ? 'approved' : 'draft',
        submitted_at: finalSubmit ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      };

      const { data: savedRow, error: upsertErr } = await supabase
        .from('investor_profiles')
        .upsert(payload, { onConflict: 'user_id' })
        .select('id')
        .single();

      if (upsertErr) throw upsertErr;

      if (finalSubmit && savedRow?.id) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const appPayload = {
          organization_id: null,
          startup_id: null,
          investor_id: savedRow.id,
          application_type: 'investor',
          applicant_name: payload.full_name,
          applicant_email: session?.user?.email || '',
          applicant_phone: payload.phone,
          form_data: {
            investor_id: savedRow.id,
            investor_type: payload.investor_type,
            organization_name: payload.organization_name,
            designation: payload.designation,
            city: payload.city,
            country: payload.country,
            linkedin_url: payload.linkedin_url,
            website: payload.website,
            sectors: payload.sectors,
            stages: payload.stages,
            ticket_size_min: payload.ticket_size_min,
            ticket_size_max: payload.ticket_size_max,
            bio: payload.bio,
          },
          status: 'approved',
          submitted_at: payload.submitted_at,
          created_by: userId,
          updated_at: payload.updated_at,
        };
        const { data: existingApp } = await supabase
          .from('applications')
          .select('id')
          .eq('investor_id', savedRow.id)
          .maybeSingle();
        if (existingApp?.id) {
          await supabase.from('applications').update(appPayload).eq('id', existingApp.id);
        } else {
          await supabase.from('applications').insert(appPayload);
        }

        router.replace(`/investor/${savedRow.id}/dashboard`);
      } else {
        setStep(nextStep);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save progress');
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    saveDraft(Math.min(4, step + 1), false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateStep(4);
    if (err) {
      setError(err);
      return;
    }
    saveDraft(4, true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const progressPct = (step / 4) * 100;

  return (
    <div className="relative min-h-screen bg-[#f8fafc] py-8 px-4 sm:px-6 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/4 -left-24 w-[420px] h-[420px] rounded-full bg-cyan-400/25 blur-[120px]" />
        <div className="absolute top-10 -right-24 w-[440px] h-[440px] rounded-full bg-indigo-500/20 blur-[130px]" />
      </div>

      <div className="relative z-10 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo size="md" href="/" />
          <span className="text-xs font-semibold text-slate-500">
            Step {step} of 4 — {STEP_LABELS[step - 1]}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full transition-all duration-300"
              />
            </div>
            <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold">
              {STEP_LABELS.map((label, i) => (
                <span
                  key={label}
                  className={`truncate ${
                    i + 1 <= step ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  {i + 1}. {label}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            {/* Step 1: Personal Info */}
            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Personal Info</h2>
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                    {form.profile_photo_url ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                    ) : (
                      <User className="w-6 h-6" />
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer">
                    {uploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>
                      {form.profile_photo_url ? 'Change Photo (Optional)' : 'Upload Photo (Optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFile(f, 'photo');
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      value={form.full_name}
                      onChange={(e) => updateField('full_name', e.target.value)}
                      placeholder="Jane Doe"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">City *</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      placeholder="Bengaluru"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Country *</label>
                    <input
                      type="text"
                      value={form.country}
                      onChange={(e) => updateField('country', e.target.value)}
                      placeholder="India"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">LinkedIn URL *</label>
                  <input
                    type="url"
                    value={form.linkedin_url}
                    onChange={(e) => updateField('linkedin_url', e.target.value)}
                    placeholder="https://linkedin.com/in/username"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {/* Step 2: Investor / Organization Info */}
            {step === 2 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Investor / Organization Info</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Investor Type *</label>
                    <select
                      value={form.investor_type}
                      onChange={(e) => updateField('investor_type', e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                    >
                      {INVESTOR_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Organization Name *
                    </label>
                    <input
                      type="text"
                      value={form.organization_name}
                      onChange={(e) => updateField('organization_name', e.target.value)}
                      placeholder="Acme Ventures"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
                    <input
                      type="text"
                      value={form.designation}
                      onChange={(e) => updateField('designation', e.target.value)}
                      placeholder="Managing Partner"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Years Active *</label>
                    <input
                      type="number"
                      min={0}
                      value={form.years_active}
                      onChange={(e) => updateField('years_active', e.target.value)}
                      placeholder="5"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Website</label>
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    placeholder="https://acme.vc"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bio *</label>
                  <textarea
                    rows={3}
                    value={form.bio}
                    onChange={(e) => updateField('bio', e.target.value)}
                    placeholder="Tell founders about your investment thesis and background..."
                    className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Investment Preferences */}
            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Investment Preferences</h2>

                <div>
                  <label className="block font-semibold text-slate-700 mb-2">Sectors *</label>
                  <div className="flex flex-wrap gap-2">
                    {SECTORS.map((sec) => {
                      const active = form.sectors.includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => toggleArrayItem('sectors', sec)}
                          className={`px-3 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          {sec}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-2">Stages *</label>
                  <div className="flex flex-wrap gap-2">
                    {STAGES.map((st) => {
                      const active = form.stages.includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => toggleArrayItem('stages', st)}
                          className={`px-3.5 py-1.5 rounded-full border font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Min Ticket Size (USD) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.ticket_size_min}
                      onChange={(e) => updateField('ticket_size_min', e.target.value)}
                      placeholder="25000"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Max Ticket Size (USD) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.ticket_size_max}
                      onChange={(e) => updateField('ticket_size_max', e.target.value)}
                      placeholder="250000"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Preferred Geography *
                    </label>
                    <input
                      type="text"
                      value={form.preferred_geography}
                      onChange={(e) => updateField('preferred_geography', e.target.value)}
                      placeholder="India, SEA, Global"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Investment Type *
                    </label>
                    <select
                      value={form.investment_type}
                      onChange={(e) => updateField('investment_type', e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                    >
                      {INVESTMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Experience & Verification */}
            {step === 4 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Experience & Verification</h2>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Past Investments Count *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.past_investments_count}
                    onChange={(e) => updateField('past_investments_count', e.target.value)}
                    placeholder="12"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Notable Portfolio Companies *
                  </label>
                  <textarea
                    rows={3}
                    value={form.notable_portfolio}
                    onChange={(e) => updateField('notable_portfolio', e.target.value)}
                    placeholder="List key startups or exits..."
                    className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Proof / Accreditation Document *
                  </label>
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <div className="flex items-center gap-2 text-slate-700 font-medium truncate">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate">
                        {form.proof_document_url
                          ? `Uploaded: ${form.proof_document_url.split('/').pop()}`
                          : 'Upload PDF, PNG, or JPG'}
                      </span>
                    </div>
                    {uploadingProof ? (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                    ) : (
                      <span className="text-blue-600 font-semibold shrink-0">Browse</span>
                    )}
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFile(f, 'proof');
                      }}
                    />
                  </label>
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.accepted_terms}
                    onChange={(e) => updateField('accepted_terms', e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-slate-600 leading-relaxed">
                    I confirm that the provided investor information is accurate and agree to the
                    platform terms.
                  </span>
                </label>
              </div>
            )}

            {/* Footer Navigation */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={step === 1 || saving}
                onClick={() => {
                  setError(null);
                  setStep((s) => Math.max(1, s - 1));
                }}
                className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleNext}
                  className="h-10 px-5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Submit Application</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
