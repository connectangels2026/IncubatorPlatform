'use client';

import React, { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { DashboardLayout } from '@/frontend/components/layouts/DashboardLayout';
import { IncubatorMouTab } from '@/frontend/components/incubator/IncubatorMouTab';
import { apiClient } from '@/services/apiClient';
import {
  Building2,
  CheckCircle2,
  Download,
  Edit2,
  Eye,
  FileText,
  Info,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  Upload,
} from 'lucide-react';

interface IncubatorProfileData {
  id: string;
  name?: string;
  logo_url?: string | null;
  tagline?: string | null;
  website?: string | null;
  founded_date?: string | null;
  founder_name?: string | null;
  founder_email?: string | null;
  phone?: string | null;
  address?: string | null;
  description?: string | null;
  one_pager_url?: string | null;
  signed_one_pager_url?: string | null;
  one_pager_uploaded_at?: string | null;
  renewal_due_at?: string | null;
}

function formatDate(d?: string | null) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getRenewalStatus(renewalDueAt?: string | null): {
  label: string;
  badgeClass: string;
} {
  if (!renewalDueAt) {
    return {
      label: 'Not uploaded',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  const dueMs = new Date(renewalDueAt).getTime();
  if (Number.isNaN(dueMs)) {
    return {
      label: 'Not uploaded',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  const daysLeft = Math.ceil((dueMs - Date.now()) / (1000 * 60 * 60 * 24));
  if (daysLeft <= 0) {
    return {
      label: `Expired (${formatDate(renewalDueAt)})`,
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (daysLeft <= 30) {
    return {
      label: `Valid until ${formatDate(renewalDueAt)}`,
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    label: `Valid until ${formatDate(renewalDueAt)}`,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

export default function IncubatorProfilePage() {
  const [profile, setProfile] = useState<IncubatorProfileData | null>(null);
  const [formData, setFormData] = useState<IncubatorProfileData>({ id: '' });
  const [activeTab, setActiveTab] = useState<'profile' | 'mou'>('profile');
  const [loading, setLoading] = useState(true);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const onePagerInputRef = useRef<HTMLInputElement>(null);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/incubator/profile');
      if (res.data?.success && res.data?.data) {
        setProfile(res.data.data);
        setFormData(res.data.data);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = async (section: string) => {
    setSaving(true);
    try {
      const payload: Record<string, any> = {};
      if (section === 'basic') {
        payload.name = formData.name || '';
        payload.logo_url = formData.logo_url || '';
        payload.tagline = formData.tagline || '';
        payload.website = formData.website || '';
        payload.founded_date = formData.founded_date || null;
      } else if (section === 'contact') {
        payload.founder_name = formData.founder_name || '';
        payload.founder_email = formData.founder_email || '';
        payload.phone = formData.phone || '';
        payload.address = formData.address || '';
      } else if (section === 'about') {
        payload.description = formData.description || '';
      }
      const res = await apiClient.patch('/incubator/profile', payload);
      if (res.data?.success && res.data?.data) {
        setProfile(res.data.data);
        setFormData(res.data.data);
        setEditingSection(null);
        showNotice('Profile updated');
      }
    } catch (err: any) {
      showNotice(err?.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (file: File, type: 'one_pager' | 'logo') => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', type);
      const res = await apiClient.post('/incubator/profile', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success && res.data?.data) {
        setProfile(res.data.data);
        setFormData(res.data.data);
        showNotice(type === 'one_pager' ? 'One-pager uploaded & renewed for 12 months' : 'Logo uploaded');
      }
    } catch (err: any) {
      showNotice(err?.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const renewal = getRenewalStatus(profile?.renewal_due_at);

  return (
    <ProtectedRoute>
      <DashboardLayout breadcrumbs={[{ label: 'Incubator Profile' }]}>
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Incubator Profile</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage your incubator identity, contact details, overview, and annual one-pager.
              </p>
            </div>
            {toast && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{toast}</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading incubator profile...</span>
            </div>
          ) : (
            <>
              <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-2xs gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeTab === 'profile'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('mou')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeTab === 'mou'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  MOU
                </button>
              </div>

              {activeTab === 'mou' ? (
                <IncubatorMouTab />
              ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs divide-y divide-slate-200 px-6">
              {/* 1. Basic */}
              <div className="py-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#312e81] flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Basic</h2>
                      <p className="text-xs text-slate-500">Name, logo, tagline, website, and founded date.</p>
                    </div>
                  </div>
                  {editingSection !== 'basic' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(profile || { id: '' });
                        setEditingSection('basic');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {editingSection === 'basic' ? (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
                        <input
                          type="text"
                          value={formData.name || ''}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Logo</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            placeholder="https://..."
                            value={formData.logo_url || ''}
                            onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })}
                            className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                          />
                          <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleFileUpload(f, 'logo');
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
                        <input
                          type="text"
                          value={formData.tagline || ''}
                          onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Website</label>
                        <input
                          type="url"
                          value={formData.website || ''}
                          onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Founded date</label>
                        <input
                          type="date"
                          value={formData.founded_date ? formData.founded_date.slice(0, 10) : ''}
                          onChange={(e) => setFormData({ ...formData, founded_date: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSection(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave('basic')}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
                    <div>
                      <span className="text-slate-500 block">Name</span>
                      <span className="font-medium text-slate-900">{profile?.name || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Logo</span>
                      {profile?.logo_url ? (
                        <img src={profile.logo_url} alt="Logo" className="w-9 h-9 rounded-lg object-cover mt-1 border border-slate-200" />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 block">Tagline</span>
                      <span className="font-medium text-slate-900">{profile?.tagline || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Website</span>
                      <span className="font-medium text-slate-900">{profile?.website || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Founded date</span>
                      <span className="font-medium text-slate-900">{formatDate(profile?.founded_date)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Contact */}
              <div className="py-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Contact</h2>
                      <p className="text-xs text-slate-500">Founder name, email, phone, and address.</p>
                    </div>
                  </div>
                  {editingSection !== 'contact' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(profile || { id: '' });
                        setEditingSection('contact');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {editingSection === 'contact' ? (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Founder name</label>
                        <input
                          type="text"
                          value={formData.founder_name || ''}
                          onChange={(e) => setFormData({ ...formData, founder_name: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                        <input
                          type="email"
                          value={formData.founder_email || ''}
                          onChange={(e) => setFormData({ ...formData, founder_email: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                        <input
                          type="text"
                          value={formData.phone || ''}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                        <input
                          type="text"
                          value={formData.address || ''}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSection(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave('contact')}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
                    <div>
                      <span className="text-slate-500 block">Founder name</span>
                      <span className="font-medium text-slate-900">{profile?.founder_name || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Email</span>
                      <span className="font-medium text-slate-900">{profile?.founder_email || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Phone</span>
                      <span className="font-medium text-slate-900">{profile?.phone || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Address</span>
                      <span className="font-medium text-slate-900">{profile?.address || '—'}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. About */}
              <div className="py-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <Info className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">About</h2>
                      <p className="text-xs text-slate-500">Incubator overview and mission.</p>
                    </div>
                  </div>
                  {editingSection !== 'about' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(profile || { id: '' });
                        setEditingSection('about');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {editingSection === 'about' ? (
                  <div className="space-y-3 pt-2">
                    <textarea
                      rows={4}
                      value={formData.description || ''}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                      placeholder="Describe your incubator..."
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSection(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave('about')}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-700 leading-relaxed pt-1">
                    {profile?.description || 'No overview provided yet.'}
                  </p>
                )}
              </div>

              {/* 4. Documents */}
              <div className="py-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Documents</h2>
                      <p className="text-xs text-slate-500">Official Incubator One-Pager (PDF, annual renewal).</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${renewal.badgeClass}`}
                    >
                      {renewal.label}
                    </span>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => onePagerInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Renew now</span>
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {profile?.one_pager_url ? 'Incubator One-Pager (PDF)' : 'No one-pager uploaded'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {profile?.one_pager_uploaded_at
                          ? `Uploaded ${formatDate(profile.one_pager_uploaded_at)}`
                          : 'Upload a PDF to start 12-month validity'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {profile?.signed_one_pager_url && (
                      <>
                        <a
                          href={profile.signed_one_pager_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </a>
                        <a
                          href={profile.signed_one_pager_url}
                          download="Incubator_One_Pager.pdf"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => onePagerInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{profile?.one_pager_url ? 'Replace PDF' : 'Upload PDF'}</span>
                    </button>
                  </div>

                  <input
                    ref={onePagerInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) handleFileUpload(file, 'one_pager');
                    }}
                  />
                </div>
              </div>
            </div>
              )}
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
