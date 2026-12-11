'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  CheckCircle2,
  Compass,
  ExternalLink,
  Handshake,
  LayoutDashboard,
  Loader2,
  LogOut,
  Pencil,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import Logo from '@/frontend/components/ui/Logo';

interface InvestorProfileData {
  id: string;
  user_id: string;
  full_name: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  profile_photo_url: string | null;
  linkedin_url: string | null;
  investor_type: string | null;
  organization_name: string | null;
  designation: string | null;
  website: string | null;
  bio: string | null;
  sectors: string[] | null;
  stages: string[] | null;
  ticket_size_min: number | null;
  ticket_size_max: number | null;
  status: string;
}

const INVESTOR_TYPES = ['Angel', 'VC', 'Firm', 'Corporate'];

export default function InvestorLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const investorId = params?.id;

  const [checking, setChecking] = useState(true);
  const [investor, setInvestor] = useState<InvestorProfileData | null>(null);
  const [userEmail, setUserEmail] = useState('');
  const [photoSrc, setPhotoSrc] = useState<string>('');

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    city: '',
    country: '',
    linkedin_url: '',
    investor_type: 'Angel',
    organization_name: '',
    designation: '',
    website: '',
    bio: '',
    profile_photo_url: '',
  });

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const resolvePhotoUrl = async (pathOrUrl: string | null) => {
    if (!pathOrUrl) {
      setPhotoSrc('');
      return;
    }
    if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
      setPhotoSrc(pathOrUrl);
      return;
    }
    const { data } = await supabase.storage
      .from('investor-docs')
      .createSignedUrl(pathOrUrl, 3600);
    setPhotoSrc(data?.signedUrl || '');
  };

  useEffect(() => {
    let active = true;
    async function verifyOwner() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace('/login');
          return;
        }
        if (!investorId) {
          router.replace('/investor/onboarding');
          return;
        }

        const { data, error } = await supabase
          .from('investor_profiles')
          .select(
            'id, user_id, full_name, phone, city, country, profile_photo_url, linkedin_url, investor_type, organization_name, designation, website, bio, sectors, stages, ticket_size_min, ticket_size_max, status'
          )
          .eq('id', investorId)
          .maybeSingle();

        if (!active) return;
        if (error || !data || data.user_id !== session.user.id) {
          router.replace('/investor/onboarding');
          return;
        }

        setUserEmail(session.user.email || '');
        setInvestor(data as InvestorProfileData);
        resolvePhotoUrl(data.profile_photo_url);
      } finally {
        if (active) setChecking(false);
      }
    }
    verifyOwner();
    return () => {
      active = false;
    };
  }, [investorId, router]);

  useEffect(() => {
    if (!profileModalOpen && !editDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileModalOpen(false);
        setEditDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [profileModalOpen, editDrawerOpen]);

  const openEditDrawer = () => {
    if (!investor) return;
    setEditForm({
      full_name: investor.full_name || '',
      phone: investor.phone || '',
      city: investor.city || '',
      country: investor.country || '',
      linkedin_url: investor.linkedin_url || '',
      investor_type: investor.investor_type || 'Angel',
      organization_name: investor.organization_name || '',
      designation: investor.designation || '',
      website: investor.website || '',
      bio: investor.bio || '',
      profile_photo_url: investor.profile_photo_url || '',
    });
    setProfileModalOpen(false);
    setEditDrawerOpen(true);
  };

  const handlePhotoUpload = async (file: File) => {
    if (!investor?.user_id) return;
    setUploadingPhoto(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `${investor.user_id}/photo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('investor-docs')
        .upload(path, file, { upsert: true });
      if (error) throw error;
      setEditForm((prev) => ({ ...prev, profile_photo_url: path }));
      resolvePhotoUrl(path);
      showToast('Photo uploaded — click Save to apply');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload photo', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!investor) return;
    if (editForm.full_name.trim().length < 2) {
      showToast('Full name must be at least 2 characters', 'error');
      return;
    }
    if (
      !editForm.phone.trim() ||
      !editForm.city.trim() ||
      !editForm.country.trim() ||
      !editForm.linkedin_url.trim()
    ) {
      showToast('Phone, city, country, and LinkedIn URL are required', 'error');
      return;
    }
    if (
      !editForm.organization_name.trim() ||
      !editForm.designation.trim() ||
      editForm.bio.trim().length < 10
    ) {
      showToast('Organization, designation, and bio (min 10 chars) are required', 'error');
      return;
    }

    setSaving(true);
    try {
      const updates = {
        full_name: editForm.full_name.trim(),
        phone: editForm.phone.trim(),
        city: editForm.city.trim(),
        country: editForm.country.trim(),
        linkedin_url: editForm.linkedin_url.trim(),
        investor_type: editForm.investor_type,
        organization_name: editForm.organization_name.trim(),
        designation: editForm.designation.trim(),
        website: editForm.website.trim() || null,
        bio: editForm.bio.trim(),
        profile_photo_url: editForm.profile_photo_url || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('investor_profiles')
        .update(updates)
        .eq('id', investor.id);

      if (error) throw error;

      // Sync linked applications row
      const { data: appRow } = await supabase
        .from('applications')
        .select('id, form_data')
        .eq('investor_id', investor.id)
        .maybeSingle();
      if (appRow?.id) {
        await supabase
          .from('applications')
          .update({
            applicant_name: updates.full_name,
            applicant_phone: updates.phone,
            form_data: {
              ...(appRow.form_data || {}),
              investor_id: investor.id,
              investor_type: updates.investor_type,
              organization_name: updates.organization_name,
              designation: updates.designation,
              city: updates.city,
              country: updates.country,
              linkedin_url: updates.linkedin_url,
              website: updates.website,
              bio: updates.bio,
            },
            updated_at: updates.updated_at,
          })
          .eq('id', appRow.id);
      }

      setInvestor((prev) => (prev ? { ...prev, ...updates } : prev));
      resolvePhotoUrl(updates.profile_photo_url);
      setEditDrawerOpen(false);
      showToast('Profile updated');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!investor) return null;

  const navItems = [
    { label: 'Overview', href: `/investor/${investorId}/dashboard`, icon: LayoutDashboard },
    { label: 'Introduced Startups', href: `/investor/${investorId}/discover`, icon: Compass },
    { label: 'My Portfolio', href: `/investor/${investorId}/portfolio`, icon: Briefcase },
    { label: 'Deal Management', href: `/investor/${investorId}/deals`, icon: Handshake },
    { label: 'Settings', href: `/investor/${investorId}/settings`, icon: Settings },
  ];

  const currentPageTitle =
    navItems.find((item) => pathname === item.href)?.label || 'Investor Portal';

  const initials = (investor.full_name || 'IN')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar */}
      <aside className="w-60 bg-white border-r border-slate-200/80 flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-6">
          <div className="px-2 pt-1">
            <Logo size="md" href={`/investor/${investorId}/dashboard`} />
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          <div className="px-2">
            <p className="text-xs font-bold text-slate-900 truncate">
              {investor.full_name || 'Investor'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {investor.organization_name || 'Investor Portal'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-6 flex items-center justify-between gap-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
            {currentPageTitle}
          </h2>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            aria-label="View investor profile"
            className="flex items-center gap-2.5 rounded-full p-1 pr-2.5 hover:bg-slate-100 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={investor.full_name || 'Investor'}
                className="w-9 h-9 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                {initials}
              </div>
            )}
            <span className="hidden sm:inline text-xs font-semibold text-slate-700 max-w-[140px] truncate">
              {investor.full_name || 'Profile'}
            </span>
          </button>
        </header>

        <main className="flex-1 p-6 sm:p-8 max-w-6xl w-full">{children}</main>
      </div>

      {/* Centered Profile Modal (View Only) */}
      {profileModalOpen && (
        <div
          onClick={() => setProfileModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Investor profile"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 text-xs"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {photoSrc ? (
                  <img
                    src={photoSrc}
                    alt={investor.full_name || 'Investor'}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 truncate">
                    {investor.full_name || 'Investor'}
                  </h3>
                  <p className="text-slate-500 truncate">
                    {investor.designation || '—'} • {investor.organization_name || '—'}
                  </p>
                  {investor.investor_type && (
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                      {investor.investor_type}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openEditDrawer}
                  className="h-8 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setProfileModalOpen(false)}
                  className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Email</p>
                <p className="font-semibold text-slate-900 mt-0.5">{userEmail || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Phone</p>
                <p className="font-semibold text-slate-900 mt-0.5">{investor.phone || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Location</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {[investor.city, investor.country].filter(Boolean).join(', ') || '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Ticket Size</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {investor.ticket_size_min || investor.ticket_size_max
                    ? `$${Number(investor.ticket_size_min || 0).toLocaleString()} – $${Number(
                        investor.ticket_size_max || 0
                      ).toLocaleString()}`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">LinkedIn</p>
                {investor.linkedin_url ? (
                  <a
                    href={investor.linkedin_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                  >
                    <span className="truncate max-w-[200px]">{investor.linkedin_url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-slate-400 mt-0.5">—</p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Website</p>
                {investor.website ? (
                  <a
                    href={investor.website}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                  >
                    <span className="truncate max-w-[200px]">{investor.website}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-slate-400 mt-0.5">—</p>
                )}
              </div>
            </div>

            {investor.bio && (
              <div className="space-y-1">
                <p className="text-[11px] text-slate-400 uppercase font-semibold">Bio</p>
                <p className="text-slate-700 leading-relaxed">{investor.bio}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold mb-1.5">Sectors</p>
                <div className="flex flex-wrap gap-1.5">
                  {investor.sectors && investor.sectors.length > 0 ? (
                    investor.sectors.map((s) => (
                      <span
                        key={s}
                        className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold text-[11px]"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-semibold mb-1.5">Stages</p>
                <div className="flex flex-wrap gap-1.5">
                  {investor.stages && investor.stages.length > 0 ? (
                    investor.stages.map((st) => (
                      <span
                        key={st}
                        className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                      >
                        {st}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Edit Profile Drawer */}
      {editDrawerOpen && (
        <div
          onClick={() => setEditDrawerOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit investor profile"
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-[420px] h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900">Edit Profile</h3>
              <button
                type="button"
                aria-label="Close edit drawer"
                onClick={() => setEditDrawerOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-3">
                {photoSrc ? (
                  <img
                    src={photoSrc}
                    alt={editForm.full_name || 'Investor'}
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer">
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>Change Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(f);
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.full_name}
                  onChange={(e) => setEditForm((p) => ({ ...p, full_name: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                <input
                  type="text"
                  required
                  value={editForm.phone}
                  onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={editForm.city}
                    onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Country *</label>
                  <input
                    type="text"
                    required
                    value={editForm.country}
                    onChange={(e) => setEditForm((p) => ({ ...p, country: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Investor Type *</label>
                <select
                  value={editForm.investor_type}
                  onChange={(e) => setEditForm((p) => ({ ...p, investor_type: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500"
                >
                  {INVESTOR_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Organization *</label>
                <input
                  type="text"
                  required
                  value={editForm.organization_name}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, organization_name: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
                <input
                  type="text"
                  required
                  value={editForm.designation}
                  onChange={(e) => setEditForm((p) => ({ ...p, designation: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">LinkedIn URL *</label>
                <input
                  type="url"
                  required
                  value={editForm.linkedin_url}
                  onChange={(e) => setEditForm((p) => ({ ...p, linkedin_url: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Website</label>
                <input
                  type="url"
                  value={editForm.website}
                  onChange={(e) => setEditForm((p) => ({ ...p, website: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bio *</label>
                <textarea
                  rows={3}
                  required
                  value={editForm.bio}
                  onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditDrawerOpen(false)}
                  className="h-9 px-4 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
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
