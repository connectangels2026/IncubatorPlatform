'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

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
const INVESTMENT_TYPES = ['Equity', 'Convertible', 'Debt'];

export default function InvestorSettingsPage() {
  const { id } = useParams<{ id: string }>();

  const [tab, setTab] = useState<'preferences' | 'account'>('preferences');
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');

  // Investment preferences
  const [sectors, setSectors] = useState<string[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [ticketMin, setTicketMin] = useState('');
  const [ticketMax, setTicketMax] = useState('');
  const [preferredGeo, setPreferredGeo] = useState('');
  const [investmentType, setInvestmentType] = useState('Equity');

  // Account
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;
        if (!active) return;

        setEmail(session.user.email || '');

        const { data, error } = await supabase
          .from('investor_profiles')
          .select('sectors, stages, ticket_size_min, ticket_size_max, preferred_geography, investment_type')
          .eq('id', id)
          .maybeSingle();

        if (!active) return;
        if (error) {
          showToast(error.message, 'error');
        } else if (data) {
          setSectors(Array.isArray(data.sectors) ? data.sectors : []);
          setStages(Array.isArray(data.stages) ? data.stages : []);
          setTicketMin(
            data.ticket_size_min !== null && data.ticket_size_min !== undefined
              ? String(data.ticket_size_min)
              : ''
          );
          setTicketMax(
            data.ticket_size_max !== null && data.ticket_size_max !== undefined
              ? String(data.ticket_size_max)
              : ''
          );
          setPreferredGeo(data.preferred_geography || '');
          setInvestmentType(data.investment_type || 'Equity');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    val: string
  ) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sectors.length === 0) {
      showToast('Select at least one sector', 'error');
      return;
    }
    if (stages.length === 0) {
      showToast('Select at least one stage', 'error');
      return;
    }
    const min = Number(ticketMin);
    const max = Number(ticketMax);
    if (!min || min <= 0 || !max || max < min) {
      showToast('Enter valid min and max ticket sizes (max >= min)', 'error');
      return;
    }
    if (!preferredGeo.trim()) {
      showToast('Preferred geography is required', 'error');
      return;
    }

    setSavingPrefs(true);
    try {
      const { error } = await supabase
        .from('investor_profiles')
        .update({
          sectors,
          stages,
          ticket_size_min: min,
          ticket_size_max: max,
          preferred_geography: preferredGeo.trim(),
          investment_type: investmentType,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;

      const { data: appRow } = await supabase
        .from('applications')
        .select('id, form_data')
        .eq('investor_id', id)
        .maybeSingle();
      if (appRow?.id) {
        await supabase
          .from('applications')
          .update({
            form_data: {
              ...(appRow.form_data || {}),
              sectors,
              stages,
              ticket_size_min: min,
              ticket_size_max: max,
              preferred_geography: preferredGeo.trim(),
              investment_type: investmentType,
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', appRow.id);
      }
      showToast('Investment preferences updated');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update preferences', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('Password must be at least 8 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Manage your investment preferences and account security.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs">
        {(
          [
            { key: 'preferences', label: 'Investment Preferences' },
            { key: 'account', label: 'Account' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-xl font-semibold transition cursor-pointer ${
              tab === t.key
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Investment Preferences Section */}
      {tab === 'preferences' && (
        <form
          onSubmit={handleSavePreferences}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-5 text-xs"
        >
          <div>
            <label className="block font-semibold text-slate-700 mb-2">Sectors *</label>
            <div className="flex flex-wrap gap-2">
              {SECTORS.map((sec) => {
                const active = sectors.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => toggleItem(sectors, setSectors, sec)}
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
                const active = stages.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleItem(stages, setStages, st)}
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
                required
                value={ticketMin}
                onChange={(e) => setTicketMin(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Max Ticket Size (USD) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={ticketMax}
                onChange={(e) => setTicketMax(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Preferred Geography *
              </label>
              <input
                type="text"
                required
                value={preferredGeo}
                onChange={(e) => setPreferredGeo(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Investment Type *</label>
              <select
                value={investmentType}
                onChange={(e) => setInvestmentType(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
              >
                {INVESTMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingPrefs}
              className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {savingPrefs && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Update Preferences</span>
            </button>
          </div>
        </form>
      )}

      {/* Account Section */}
      {tab === 'account' && (
        <div className="space-y-5 text-xs">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-3">
            <label className="block font-semibold text-slate-700">Email (read-only)</label>
            <input
              type="email"
              readOnly
              value={email}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 focus:outline-none"
            />
          </div>

          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Change Password</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingPassword}
                className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
