'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import SuperAdminSidebar from '@/frontend/components/super-admin/Sidebar';
import SuperAdminTopHeader from '@/frontend/components/super-admin/TopHeader';
import { supabase } from '@/backend/lib/supabase';
import { Shield, Upload, Loader2, KeyRound, LogOut, CheckCircle2, Check } from 'lucide-react';

const PRESET_AVATARS = [
  '/avatars/admin-1.svg',
  '/avatars/admin-2.svg',
  '/avatars/admin-3.svg',
];

export default function SuperAdminProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [role] = useState('Super Admin');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
        const res = await fetch('/api/v1/super-admin/profile', { headers });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          const cleanName = String(json.data.full_name || '')
            .replace(/\s*\(super\s*admin\)\s*$/i, '')
            .trim();
          setFullName(cleanName || json.data.full_name || '');
          setEmail(json.data.email || '');
          setPhone(json.data.phone || '');
          setAvatarUrl(json.data.avatar_url || '');
        }
      } catch {
        showToast('Failed to load profile', 'error');
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/v1/super-admin/profile/avatar', {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.avatar_url) {
        throw new Error(json?.error || 'Failed to upload avatar');
      }
      setAvatarUrl(json.avatar_url);
      showToast('Avatar updated');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload avatar', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSelectPresetAvatar = async (preset: string) => {
    if (preset === avatarUrl) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch('/api/v1/super-admin/profile', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          full_name: (fullName.trim() || 'Super Admin'),
          phone: phone.trim(),
          avatar_url: preset,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Failed to update avatar');
      }
      setAvatarUrl(preset);
      showToast('Preset avatar saved');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update avatar', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      showToast('Full name must be at least 2 characters', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch('/api/v1/super-admin/profile', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          avatar_url: avatarUrl.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update profile');
      }
      showToast('Profile saved');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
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
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const res = await fetch('/api/v1/super-admin/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'change_password', password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update password');
      }
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOutAll = async () => {
    setSigningOutAll(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
      const res = await fetch('/api/v1/super-admin/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'signout_all' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to sign out');
      }
      await supabase.auth.signOut();
      router.replace('/super-admin/login');
    } catch (err: any) {
      showToast(err?.message || 'Failed to sign out of all devices', 'error');
      setSigningOutAll(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SuperAdminSidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <SuperAdminTopHeader />

        <main className="px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-4xl">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">My Profile</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Manage your Super Admin account details, password, and active sessions.
            </p>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse space-y-4">
              <div className="h-14 w-14 rounded-full bg-slate-200" />
              <div className="h-9 bg-slate-100 rounded-xl w-1/2" />
              <div className="h-9 bg-slate-100 rounded-xl w-1/2" />
            </div>
          ) : (
            <>
              <form
                onSubmit={handleSaveProfile}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-5 text-xs"
              >
                <div className="flex items-center gap-4 flex-wrap">
                  <img
                    src={
                      avatarUrl ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
                    }
                    alt={fullName || 'Super Admin'}
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer">
                        {uploadingAvatar ? (
                          <Loader2 className="w-3.5 h-3.5 text-slate-500 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingAvatar}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleAvatarUpload(f);
                          }}
                        />
                      </label>
                      <div className="flex items-center gap-3" role="radiogroup" aria-label="Preset avatars">
                        {PRESET_AVATARS.map((preset, idx) => {
                          const selected = avatarUrl === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => handleSelectPresetAvatar(preset)}
                              aria-label={`Select preset avatar ${idx + 1}`}
                              aria-checked={selected}
                              role="radio"
                              className={`relative w-12 h-12 rounded-full border transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#28227A] ${
                                selected
                                  ? 'ring-2 ring-[#28227A] ring-offset-2 border-[#28227A]'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <img src={preset} alt={`Preset avatar ${idx + 1}`} className="w-full h-full object-cover rounded-full" />
                              {selected && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#28227A] text-white flex items-center justify-center ring-2 ring-white">
                                  <Check className="w-3 h-3" strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400">PNG, JPG up to 2MB or choose a preset</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#28227A]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#28227A]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Email (read-only)</label>
                    <input
                      type="email"
                      readOnly
                      value={email}
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Role (read-only)</label>
                    <div className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold">
                      <Shield className="w-3.5 h-3.5 text-[#28227A]" />
                      <span>{role}</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="h-9 px-4 rounded-xl bg-[#28227A] hover:bg-[#1E1960] disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Profile</span>
                  </button>
                </div>
              </form>

              <form
                id="password"
                onSubmit={handleChangePassword}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#28227A]" />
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
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#28227A]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#28227A]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 flex-wrap">
                  <button
                    type="button"
                    disabled={signingOutAll}
                    onClick={handleSignOutAll}
                    className="h-9 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {signingOutAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5" />
                    )}
                    <span>Sign out of all devices</span>
                  </button>

                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update Password</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </main>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
