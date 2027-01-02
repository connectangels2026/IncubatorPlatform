'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/frontend/context/AuthContext';
import { supabase } from '@/backend/lib/supabase';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { DashboardLayout } from '@/frontend/components/layouts/DashboardLayout';
import { FileViewerModal } from '@/frontend/components/common/FileViewerModal';
import {
  makeIncubatorCacheKey,
  readIncubatorCache,
  writeIncubatorCache,
} from '@/frontend/lib/incubatorCache';
import {
  AlertCircle,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/frontend/components/ui/button';

type CollaboratorType = 'Investor' | 'Partner' | 'Corporate' | 'Academic';

interface LinkedStartupSummary {
  id: string;
  name: string;
  founder_name?: string | null;
  sector?: string | null;
  stage?: string | null;
  status?: string | null;
  tagline?: string | null;
  website?: string | null;
}

interface CollaboratorProfile {
  website?: string;
  address?: string;
  about?: string;
  sectors?: string[];
  ticket_size?: string;
}

interface Collaborator {
  id: string;
  name: string;
  type: CollaboratorType;
  contact_name: string;
  email: string;
  phone?: string | null;
  status: 'Pending' | 'Active';
  mou_signed: boolean;
  mou_status: 'Pending' | 'Signed';
  mou_file_name?: string | null;
  mou_signed_url?: string | null;
  mou_signed_at?: string | null;
  profile?: CollaboratorProfile;
  investor_profile_id?: string | null;
  auth_user_id?: string | null;
  matched_startups: string[];
  linked_startups?: LinkedStartupSummary[];
  created_at?: string;
}

interface CredentialsModalState {
  title: string;
  login_url: string;
  email: string;
  password: string;
}

export default function CollaboratorsPage() {
  const { user, organization } = useAuth();
  const orgId =
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null) ||
    '';

  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [orgStartups, setOrgStartups] = useState<LinkedStartupSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  // Toast
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Add modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<CollaboratorType>('Investor');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [createMouFile, setCreateMouFile] = useState<File | null>(null);
  const [selectedStartupIds, setSelectedStartupIds] = useState<string[]>([]);
  const [startupSearch, setStartupSearch] = useState('');
  const [startupDropdownOpen, setStartupDropdownOpen] = useState(false);

  // One-time credentials modal
  const [credentials, setCredentials] = useState<CredentialsModalState | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedField, setCopiedField] = useState<'login_url' | 'email' | 'password' | null>(null);

  // Sign MoU modal
  const [mouTarget, setMouTarget] = useState<Collaborator | null>(null);
  const [mouFile, setMouFile] = useState<File | null>(null);
  const [mouSaving, setMouSaving] = useState(false);

  // Link startups modal
  const [linkTarget, setLinkTarget] = useState<Collaborator | null>(null);
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);

  // Reset password busy
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);

  // In-app PDF Viewer state (reuses FileViewerModal; never opens a new tab)
  const [mouViewer, setMouViewer] = useState<{
    isOpen: boolean;
    url: string | null;
    title: string;
    subtitle?: string;
  }>({ isOpen: false, url: null, title: 'MoU Document' });
  const [mouViewerLoadingId, setMouViewerLoadingId] = useState<string | null>(null);

  const openMouViewer = async (collab: Collaborator) => {
    setMouViewerLoadingId(collab.id);
    try {
      const headers = await getAuthHeaders(false);
      // Fetch fresh short-lived signed URL from server (never cached)
      const res = await fetch(`/api/v1/collaborators/${collab.id}`, {
        headers,
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      const signedUrl: string | null = json?.data?.mou_signed_url || collab.mou_signed_url || null;
      if (!signedUrl) {
        showToast('MoU document is unavailable.', 'error');
        return;
      }
      setMouViewer({
        isOpen: true,
        url: signedUrl,
        title: json?.data?.mou_file_name || collab.mou_file_name || 'Signed MoU',
        subtitle: collab.name,
      });
    } catch {
      showToast('Failed to load MoU preview.', 'error');
    } finally {
      setMouViewerLoadingId(null);
    }
  };

  // Profile Drawer state
  const [profileTarget, setProfileTarget] = useState<Collaborator | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    type: 'Partner' as CollaboratorType,
    name: '',
    contact_name: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    about: '',
    sectors: '',
    ticket_size: '',
  });
  const [drawerMouFile, setDrawerMouFile] = useState<File | null>(null);
  const [drawerStartupSearch, setDrawerStartupSearch] = useState('');

  const openProfileDrawer = (c: Collaborator) => {
    setProfileTarget(c);
    setProfileError(null);
    setDrawerMouFile(null);
    setDrawerStartupSearch('');
    setProfileForm({
      type: c.type,
      name: c.name || '',
      contact_name: c.contact_name || '',
      email: c.email || '',
      phone: c.phone || '',
      website: c.profile?.website || '',
      address: c.profile?.address || '',
      about: c.profile?.about || '',
      sectors: Array.isArray(c.profile?.sectors) ? c.profile!.sectors!.join(', ') : '',
      ticket_size: c.profile?.ticket_size || '',
    });
  };

  useEffect(() => {
    if (!profileTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [profileTarget]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileTarget) return;
    setProfileError(null);
    if (!profileForm.name.trim()) {
      setProfileError('Organization name is required.');
      return;
    }
    if (!profileForm.contact_name.trim()) {
      setProfileError('Collaborator name is required.');
      return;
    }
    if (!profileForm.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileForm.email.trim())) {
      setProfileError('A valid email is required.');
      return;
    }

    setProfileSaving(true);
    try {
      const headers = await getAuthHeaders(true);
      const payload = {
        type: profileForm.type,
        name: profileForm.name.trim(),
        contact_name: profileForm.contact_name.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim() || null,
        profile: {
          website: profileForm.website.trim(),
          address: profileForm.address.trim(),
          about: profileForm.about.trim(),
          ...(profileForm.type === 'Investor'
            ? {
                sectors: profileForm.sectors
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                ticket_size: profileForm.ticket_size.trim(),
              }
            : {}),
        },
      };
      const res = await fetch(`/api/v1/collaborators/${profileTarget.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to save profile');
      }
      let updated: Collaborator = json.data;

      if (drawerMouFile) {
        const authOnlyHeaders = await getAuthHeaders(false);
        const fd = new FormData();
        fd.append('file', drawerMouFile);
        const mouRes = await fetch(`/api/v1/collaborators/${profileTarget.id}/mou/sign`, {
          method: 'POST',
          headers: authOnlyHeaders,
          body: fd,
        });
        const mouJson = await mouRes.json().catch(() => null);
        if (!mouRes.ok || !mouJson?.success) {
          throw new Error(mouJson?.error || 'Profile saved, but MoU upload failed');
        }
        updated = mouJson.data;
        setDrawerMouFile(null);
      }

      setCollaborators((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setProfileTarget(updated);
      showToast('Collaborator profile saved.');
    } catch (err: any) {
      setProfileError(err?.message || 'Failed to save profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const getAuthHeaders = useCallback(
    async (isJson = true): Promise<Record<string, string>> => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Not authenticated. Please sign in again.');
      }
      const headers: Record<string, string> = {
        Authorization: `Bearer ${session.access_token}`,
      };
      if (isJson) headers['Content-Type'] = 'application/json';
      if (orgId) headers['x-org-id'] = orgId;
      return headers;
    },
    [orgId]
  );

  const cacheKey =
    user?.id && orgId
      ? makeIncubatorCacheKey(user.id, orgId, 'collaborators')
      : '';

  const sanitizeForCache = (list: Collaborator[]) =>
    list.map(({ mou_signed_url: _u, ...rest }) => rest);

  // Show cached sessionStorage list instantly on reload (no document URLs/tokens/passwords)
  useEffect(() => {
    if (!cacheKey) return;
    const cached = readIncubatorCache<{ collaborators: Collaborator[]; startups: LinkedStartupSummary[] }>(cacheKey);
    if (cached?.data) {
      setCollaborators(Array.isArray(cached.data.collaborators) ? cached.data.collaborators : []);
      setOrgStartups(Array.isArray(cached.data.startups) ? cached.data.startups : []);
      setLoadingList(false);
    }
  }, [cacheKey]);

  const fetchCollaborators = useCallback(async () => {
    const hasCached = Boolean(cacheKey && readIncubatorCache(cacheKey));
    if (!hasCached) setLoadingList(true);
    setLoadError(null);
    try {
      const headers = await getAuthHeaders(false);
      const res = await fetch('/api/v1/collaborators', { headers, cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to load collaborators');
      }
      const nextCollabs = Array.isArray(json.data) ? json.data : [];
      const nextStartups = Array.isArray(json.startups) ? json.startups : [];
      setCollaborators(nextCollabs);
      setOrgStartups(nextStartups);
      if (cacheKey) {
        writeIncubatorCache(cacheKey, {
          collaborators: sanitizeForCache(nextCollabs),
          startups: nextStartups,
        });
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load collaborators');
      if (!hasCached) setCollaborators([]);
    } finally {
      setLoadingList(false);
    }
  }, [getAuthHeaders, cacheKey]);

  useEffect(() => {
    if (user) {
      fetchCollaborators();
    }
  }, [user, fetchCollaborators]);

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!type) {
      setFormError('Collaborator type is required.');
      return;
    }
    if (!name.trim()) {
      setFormError('Organization name is required.');
      return;
    }
    if (!contactName.trim()) {
      setFormError('Collaborator name is required.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('A valid collaborator email is required.');
      return;
    }
    if (createMouFile && createMouFile.type !== 'application/pdf' && !createMouFile.name.toLowerCase().endsWith('.pdf')) {
      setFormError('MoU file must be a PDF.');
      return;
    }

    setSaving(true);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch('/api/v1/collaborators', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          type,
          contact_name: contactName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to save collaborator');
      }

      let created: Collaborator = json.data;
      const warnings: string[] = [];

      // Upload MoU PDF if provided
      if (createMouFile) {
        const authOnlyHeaders = await getAuthHeaders(false);
        const formData = new FormData();
        formData.append('file', createMouFile);
        const mouRes = await fetch(`/api/v1/collaborators/${created.id}/mou/sign`, {
          method: 'POST',
          headers: authOnlyHeaders,
          body: formData,
        });
        const mouJson = await mouRes.json().catch(() => null);
        if (mouRes.ok && mouJson?.success && mouJson.data) {
          created = mouJson.data;
        } else {
          warnings.push(mouJson?.error || 'MoU upload failed');
        }
      }

      // Link selected startups if any
      if (selectedStartupIds.length > 0) {
        const authOnlyHeaders = await getAuthHeaders(false);
        for (const startupId of selectedStartupIds) {
          const linkRes = await fetch(`/api/v1/collaborators/${created.id}/startups/${startupId}`, {
            method: 'POST',
            headers: authOnlyHeaders,
          });
          const linkJson = await linkRes.json().catch(() => null);
          if (linkRes.ok && linkJson?.success && linkJson.data) {
            created = linkJson.data;
          } else {
            warnings.push(linkJson?.error || 'Startup link failed');
          }
        }
      }

      setCollaborators((prev) => [created, ...prev]);
      setIsModalOpen(false);
      setName('');
      setContactName('');
      setEmail('');
      setPhone('');
      setCreateMouFile(null);
      setSelectedStartupIds([]);
      setStartupSearch('');
      setStartupDropdownOpen(false);
      setType('Investor');

      if (json.credentials) {
        setCopiedAll(false);
        setCredentials({
          title: 'Investor Account Created',
          login_url: json.credentials.login_url,
          email: json.credentials.email,
          password: json.credentials.password,
        });
      } else if (json.existing_account) {
        showToast('Email already exists — linked to your incubator without resetting the password.');
      } else if (warnings.length > 0) {
        showToast(`${created.name} added, but: ${warnings[0]}`, 'error');
      } else {
        showToast(`${created.name} added.`);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save collaborator');
    } finally {
      setSaving(false);
    }
  };

  const handleSignMou = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mouTarget) return;
    setMouSaving(true);
    try {
      const headers = await getAuthHeaders(false);
      const formData = new FormData();
      if (mouFile) formData.append('file', mouFile);

      const res = await fetch(`/api/v1/collaborators/${mouTarget.id}/mou/sign`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to mark MoU as signed');
      }
      const updated: Collaborator = json.data;
      setCollaborators((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setMouTarget(null);
      setMouFile(null);
      showToast(`MoU signed for ${updated.name}.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to sign MoU', 'error');
    } finally {
      setMouSaving(false);
    }
  };

  const handleToggleStartupLink = async (collab: Collaborator, startupId: string, isLinked: boolean) => {
    setLinkBusyId(startupId);
    try {
      const headers = await getAuthHeaders(false);
      const res = await fetch(`/api/v1/collaborators/${collab.id}/startups/${startupId}`, {
        method: isLinked ? 'DELETE' : 'POST',
        headers,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to update startup link');
      }
      const updated: Collaborator = json.data;
      setCollaborators((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setLinkTarget(updated);
      if (profileTarget?.id === updated.id) setProfileTarget(updated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update startup link', 'error');
    } finally {
      setLinkBusyId(null);
    }
  };

  const handleResetPassword = async (collab: Collaborator) => {
    setResetBusyId(collab.id);
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(`/api/v1/collaborators/${collab.id}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'reset_password' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.credentials) {
        throw new Error(json?.error || 'Failed to reset password');
      }
      setCopiedAll(false);
      setCredentials({
        title: `New Password for ${collab.name}`,
        login_url: json.credentials.login_url,
        email: json.credentials.email,
        password: json.credentials.password,
      });
    } catch (err: any) {
      showToast(err?.message || 'Failed to reset password', 'error');
    } finally {
      setResetBusyId(null);
    }
  };

  const handleCopyField = async (field: 'login_url' | 'email' | 'password', value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
  };

  const handleCopyAll = async () => {
    if (!credentials) return;
    const text = `Login URL: ${credentials.login_url}\nEmail: ${credentials.email}\nTemporary Password: ${credentials.password}`;
    await navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const filtered = collaborators.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(q) ||
      (c.contact_name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q);
    const matchesType = typeFilter === 'all' || c.type.toLowerCase() === typeFilter.toLowerCase();
    return matchesSearch && matchesType;
  });

  return (
    <ProtectedRoute>
      <DashboardLayout breadcrumbs={[{ label: 'Collaborators' }]}>
        <div className="space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Collaborators</h1>
              <p className="text-sm text-slate-500 mt-1">
                Manage investment partners, corporate affiliates, and academic institutional linkages.
              </p>
            </div>
            <Button
              onClick={() => {
                setFormError(null);
                setCreateMouFile(null);
                setSelectedStartupIds([]);
                setStartupSearch('');
                setStartupDropdownOpen(false);
                setIsModalOpen(true);
              }}
              className="gap-1.5 bg-[#312e81] hover:bg-[#1e1b4b] text-white font-medium text-xs px-4 py-2 rounded-lg shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add collaborator</span>
            </Button>
          </div>

          {/* Filters & Search */}
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3 justify-between items-center">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search partner name, contact, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#312e81]"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              {['all', 'Investor', 'Corporate', 'Academic', 'Partner'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t === 'all' ? 'All partners' : t}
                </button>
              ))}
            </div>
          </div>

          {/* Error State */}
          {loadError && !loadingList && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={fetchCollaborators}
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Loading State */}
          {loadingList && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 h-44 animate-pulse space-y-3">
                  <div className="h-6 w-20 bg-slate-100 rounded" />
                  <div className="h-4 w-40 bg-slate-200 rounded" />
                  <div className="h-3 w-32 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          )}

          {/* Grid of Collaborators */}
          {!loadingList && !loadError && filtered.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((c) => {
                const hasMouFile = Boolean(c.mou_signed_url || c.mou_file_name);
                const isActive = c.status === 'Active' || hasMouFile;
                return (
                <div
                  key={c.id}
                  onClick={() => openProfileDrawer(c)}
                  className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-xs hover:border-[#312e81]/40 transition flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#312e81] flex items-center justify-center font-semibold text-xs">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {isActive ? 'Active' : 'Pending'}
                        </span>
                        <span
                          className={`text-xs font-normal px-2 py-0.5 rounded border ${
                            c.type === 'Investor'
                              ? 'bg-indigo-50 text-[#312e81] border-indigo-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {c.type}
                        </span>
                      </div>
                    </div>

                    <h3 className="font-semibold text-slate-900 text-sm">{c.name}</h3>
                    <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-2">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          <span className="font-medium text-slate-800">{c.contact_name || '—'}</span>
                        </span>
                      </p>
                      {c.email && (
                        <p className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{c.email}</span>
                        </p>
                      )}
                      {c.phone && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{c.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t border-slate-100 space-y-2.5 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <FileCheck
                          className={`w-3.5 h-3.5 ${hasMouFile ? 'text-emerald-600' : 'text-slate-400'}`}
                        />
                        <span>
                          MoU:{' '}
                          {hasMouFile ? (
                            <strong className="font-medium text-emerald-700">Signed</strong>
                          ) : (
                            'Pending'
                          )}
                        </span>
                        {hasMouFile ? (
                          <button
                            type="button"
                            disabled={mouViewerLoadingId === c.id}
                            onClick={() => openMouViewer(c)}
                            className="text-[#312e81] hover:underline font-medium inline-flex items-center gap-0.5 ml-1 cursor-pointer disabled:opacity-50"
                            title={c.mou_file_name || 'View MoU'}
                          >
                            {mouViewerLoadingId === c.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <>
                                <span>View</span>
                                <ExternalLink className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setMouFile(null);
                              setMouTarget(c);
                            }}
                            className="text-[#312e81] hover:underline font-medium ml-1 inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            <span>Upload</span>
                          </button>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLinkTarget(c)}
                        className="font-medium text-slate-600 hover:text-[#312e81] bg-slate-100 hover:bg-indigo-50 px-2 py-0.5 rounded transition cursor-pointer"
                        title="Link or edit startups"
                      >
                        {c.matched_startups?.length || 0}{' '}
                        {(c.matched_startups?.length || 0) === 1 ? 'startup' : 'startups'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMouFile(null);
                          setMouTarget(c);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>{hasMouFile ? 'Update MoU' : 'Upload MoU'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLinkTarget(c)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Link startups</span>
                      </button>

                      {c.type === 'Investor' && (
                        <button
                          type="button"
                          disabled={resetBusyId === c.id}
                          onClick={() => handleResetPassword(c)}
                          className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[#312e81] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {resetBusyId === c.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <KeyRound className="w-3 h-3" />
                          )}
                          <span>Reset password</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {/* Empty State */}
          {!loadingList && !loadError && filtered.length === 0 && (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
              <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-700">
                {collaborators.length === 0 ? 'No collaborators yet' : 'No matching collaborators'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {collaborators.length === 0
                  ? 'Click "Add collaborator" to add an investor, corporate, academic, or ecosystem partner.'
                  : 'Try adjusting your search or category filter.'}
              </p>
            </div>
          )}

          {/* Modal: Add Collaborator */}
          {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-[720px] w-full max-h-[90vh] flex flex-col overflow-hidden">
                {/* Fixed Header */}
                <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Add New Collaborator</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Register an institutional investor, corporate, academic, or ecosystem partner.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer shrink-0"
                    aria-label="Close modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Scrollable Body (single scrollbar) */}
                <form
                  id="add-collaborator-form"
                  onSubmit={handleAddCollaborator}
                  className="flex-1 overflow-y-auto px-6 py-5 space-y-4"
                >
                  {formError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Row 1: Type | Organization name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Collaborator type <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={type}
                        onChange={(e) => setType(e.target.value as CollaboratorType)}
                        className="w-full h-10 text-xs px-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81] bg-white"
                      >
                        <option value="Investor">Investor</option>
                        <option value="Corporate">Corporate</option>
                        <option value="Academic">Academic</option>
                        <option value="Partner">Partner</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Organization name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Matrix Partners India"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full h-10 text-xs px-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
                      />
                    </div>
                  </div>

                  {/* Row 2: Contact person | Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Collaborator name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Vikram Singhania"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full h-10 text-xs px-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Collaborator email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="vikram@partner.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full h-10 text-xs px-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
                      />
                    </div>
                  </div>

                  {/* Row 3: Phone | MoU upload (compact one-line, same height) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
                      <input
                        type="text"
                        placeholder="+91-98..."
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full h-10 text-xs px-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">MoU upload (PDF)</label>
                      <label className="w-full h-10 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs text-slate-600 flex items-center justify-between gap-2 transition">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className={`truncate ${createMouFile ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>
                            {createMouFile ? createMouFile.name : 'Upload PDF (optional)'}
                          </span>
                        </span>
                        {createMouFile && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.preventDefault();
                              setCreateMouFile(null);
                            }}
                            aria-label="Remove MoU file"
                            className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          onChange={(e) => setCreateMouFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Full-width Link startups: inline searchable multi-select dropdown + removable chips */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">Link startups</label>
                      {selectedStartupIds.length > 0 && (
                        <span className="text-[11px] font-medium text-[#312e81]">
                          {selectedStartupIds.length} selected
                        </span>
                      )}
                    </div>

                    {(() => {
                      const q = startupSearch.trim().toLowerCase();
                      const filteredStartups = orgStartups.filter((st) => {
                        if (!q) return true;
                        return (
                          st.name.toLowerCase().includes(q) ||
                          (st.founder_name || '').toLowerCase().includes(q)
                        );
                      });
                      const filteredIds = filteredStartups.map((st) => st.id);

                      return (
                        <div className="w-full">
                          <button
                            type="button"
                            onClick={() => setStartupDropdownOpen((o) => !o)}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81] cursor-pointer"
                          >
                            <span className={selectedStartupIds.length > 0 ? 'text-slate-800 font-medium' : 'text-slate-400'}>
                              {selectedStartupIds.length > 0
                                ? `${selectedStartupIds.length} ${selectedStartupIds.length === 1 ? 'startup' : 'startups'} selected`
                                : 'Select startups to link...'}
                            </span>
                            <span className="text-[10px] text-slate-400">{startupDropdownOpen ? '▲' : '▼'}</span>
                          </button>

                          {startupDropdownOpen && (
                            <div className="mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                              <div className="p-2 border-b border-slate-100 space-y-2">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={startupSearch}
                                    onChange={(e) => setStartupSearch(e.target.value)}
                                    placeholder="Search by startup or founder name..."
                                    className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#312e81]/20 focus:border-[#312e81]"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-500">
                                    {selectedStartupIds.length} selected
                                    {q ? ` · ${filteredStartups.length} matching` : ` · ${orgStartups.length} total`}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={filteredIds.length === 0}
                                      onClick={() =>
                                        setSelectedStartupIds((prev) =>
                                          Array.from(new Set([...prev, ...filteredIds]))
                                        )
                                      }
                                      className="font-semibold text-[#312e81] hover:underline disabled:opacity-40 cursor-pointer"
                                    >
                                      Select all
                                    </button>
                                    <button
                                      type="button"
                                      disabled={selectedStartupIds.length === 0}
                                      onClick={() => setSelectedStartupIds([])}
                                      className="font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                                    >
                                      Clear
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="max-h-[280px] overflow-y-auto divide-y divide-slate-100">
                                {loadingList ? (
                                  <div className="p-4 text-center text-xs text-slate-400 inline-flex items-center justify-center gap-1.5 w-full">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Loading startups...</span>
                                  </div>
                                ) : filteredStartups.length === 0 ? (
                                  <p className="p-4 text-center text-xs text-slate-400">No startups found</p>
                                ) : (
                                  filteredStartups.map((st) => {
                                    const checked = selectedStartupIds.includes(st.id);
                                    return (
                                      <label
                                        key={st.id}
                                        className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() =>
                                            setSelectedStartupIds((prev) =>
                                              checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                                            )
                                          }
                                          className="rounded border-slate-300 accent-[#312e81] shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <p className="font-medium text-slate-800 truncate">{st.name}</p>
                                          <p className="text-[10px] text-slate-500 truncate">
                                            {[st.founder_name, st.sector, st.stage].filter(Boolean).join(' · ')}
                                          </p>
                                        </div>
                                      </label>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Selected startups as removable chips */}
                    {selectedStartupIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {selectedStartupIds.map((sid) => {
                          const st = orgStartups.find((s) => s.id === sid);
                          return (
                            <span
                              key={sid}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[#312e81] text-[11px] font-medium"
                            >
                              <span className="truncate max-w-[180px]">{st?.name || 'Startup'}</span>
                              <button
                                type="button"
                                onClick={() => setSelectedStartupIds((prev) => prev.filter((id) => id !== sid))}
                                aria-label={`Remove ${st?.name || 'startup'}`}
                                className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </form>

                {/* Fixed Footer */}
                <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsModalOpen(false)}
                    className="h-9 text-xs font-semibold px-4 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    form="add-collaborator-form"
                    disabled={saving}
                    className="h-9 bg-[#312e81] hover:bg-[#1e1b4b] text-white font-bold text-xs px-4 rounded-xl cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Partner'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Modal: One-time Investor Credentials */}
          {credentials && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{credentials.title}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Share these credentials with the investor to sign in.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCredentials(null);
                      setCopiedAll(false);
                      setCopiedField(null);
                    }}
                    aria-label="Close credentials modal"
                    className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-amber-800">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Password is shown once and never stored. Investor must change it on first login.</span>
                </div>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden text-xs">
                  {(
                    [
                      { key: 'login_url', label: 'Login URL', value: credentials.login_url, monoBold: false },
                      { key: 'email', label: 'Email', value: credentials.email, monoBold: false },
                      { key: 'password', label: 'Password', value: credentials.password, monoBold: true },
                    ] as const
                  ).map((row) => (
                    <div key={row.key} className="px-3.5 py-2.5 bg-slate-50/60 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-medium text-slate-500 w-20 shrink-0">{row.label}</span>
                      <span
                        className={`flex-1 min-w-0 font-mono truncate ${
                          row.monoBold ? 'font-bold text-[#312e81]' : 'text-slate-900'
                        }`}
                        title={row.value}
                      >
                        {row.value}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyField(row.key, row.value)}
                        className="h-7 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedField === row.key ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyAll}
                    className="h-9 text-xs font-semibold px-4 rounded-xl gap-1.5 cursor-pointer"
                  >
                    {copiedAll ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy all</span>
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setCredentials(null);
                      setCopiedAll(false);
                      setCopiedField(null);
                    }}
                    className="h-9 bg-[#312e81] hover:bg-[#1e1b4b] text-white text-xs font-semibold px-4 rounded-xl cursor-pointer"
                  >
                    Done
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Sign MoU */}
          {mouTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
              <form
                onSubmit={handleSignMou}
                className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Sign MoU — {mouTarget.name}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload the signed MoU document to update status to Signed.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMouTarget(null)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <label className="block border border-dashed border-slate-300 rounded-xl p-5 text-center cursor-pointer hover:bg-slate-50 transition">
                  <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-700">
                    {mouFile ? mouFile.name : 'Choose PDF or document file (optional)'}
                  </p>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                    onChange={(e) => setMouFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMouTarget(null)}
                    className="text-xs px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={mouSaving}
                    className="bg-[#312e81] hover:bg-[#1e1b4b] text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
                  >
                    {mouSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Mark Signed'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Modal: Link Startups */}
          {linkTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
              <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Link Startups — {linkTarget.name}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Linked Investor partners can view shared details of these startups (read-only).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkTarget(null)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {orgStartups.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No active startups found in your incubator.
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {orgStartups.map((st) => {
                      const isLinked = (linkTarget.matched_startups || []).includes(st.id);
                      const busy = linkBusyId === st.id;
                      return (
                        <div key={st.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{st.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[st.sector, st.stage].filter(Boolean).join(' · ') || 'Startup'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleStartupLink(linkTarget, st.id, isLinked)}
                            className={`px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer disabled:opacity-50 ${
                              isLinked
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isLinked ? (
                              'Linked'
                            ) : (
                              'Link'
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => setLinkTarget(null)}
                    className="bg-[#312e81] hover:bg-[#1e1b4b] text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Done
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Collaborator Profile Drawer (same right-slide pattern as startups/mentors) */}
          {profileTarget && (
            <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label={profileTarget.name}>
              <div
                onClick={() => setProfileTarget(null)}
                className="fixed inset-0 bg-slate-900/30 backdrop-blur-2xs"
              />
              <div className="fixed inset-y-0 right-0 flex max-w-full w-full sm:w-auto z-10">
                <aside className="w-full sm:w-[520px] max-w-full bg-white border-l border-slate-200 shadow-2xl flex flex-col h-full">
                  {/* Drawer Header */}
                  <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-bold text-slate-900 truncate">{profileTarget.name}</h2>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            profileTarget.status === 'Active' || profileTarget.mou_signed_url || profileTarget.mou_file_name
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {profileTarget.status === 'Active' || profileTarget.mou_signed_url || profileTarget.mou_file_name ? 'Active' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {profileTarget.type} · MoU:{' '}
                        <span className="font-medium text-slate-700">
                          {profileTarget.mou_signed_url || profileTarget.mou_file_name ? 'Signed' : 'Pending'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfileTarget(null)}
                      aria-label="Close collaborator profile"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Drawer Scrollable Body */}
                  <form
                    id="collaborator-profile-form"
                    onSubmit={handleSaveProfile}
                    className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs"
                  >
                    {profileError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{profileError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Collaborator type</label>
                        <select
                          value={profileForm.type}
                          onChange={(e) => setProfileForm((p) => ({ ...p, type: e.target.value as CollaboratorType }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#312e81]"
                        >
                          <option value="Investor">Investor</option>
                          <option value="Corporate">Corporate</option>
                          <option value="Academic">Academic</option>
                          <option value="Partner">Partner</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Organization name *</label>
                        <input
                          type="text"
                          required
                          value={profileForm.name}
                          onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Collaborator name *</label>
                        <input
                          type="text"
                          required
                          value={profileForm.contact_name}
                          onChange={(e) => setProfileForm((p) => ({ ...p, contact_name: e.target.value }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Collaborator email *</label>
                        <input
                          type="email"
                          required
                          value={profileForm.email}
                          onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                        <input
                          type="text"
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Website</label>
                        <input
                          type="text"
                          placeholder="https://..."
                          value={profileForm.website}
                          onChange={(e) => setProfileForm((p) => ({ ...p, website: e.target.value }))}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Address</label>
                      <input
                        type="text"
                        placeholder="City, State, Country"
                        value={profileForm.address}
                        onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">About</label>
                      <textarea
                        rows={3}
                        placeholder="Brief overview of the collaborator..."
                        value={profileForm.about}
                        onChange={(e) => setProfileForm((p) => ({ ...p, about: e.target.value }))}
                        className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                      />
                    </div>

                    {profileForm.type === 'Investor' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Sectors (comma-separated)</label>
                          <input
                            type="text"
                            placeholder="FinTech, AI, SaaS"
                            value={profileForm.sectors}
                            onChange={(e) => setProfileForm((p) => ({ ...p, sectors: e.target.value }))}
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Ticket size</label>
                          <input
                            type="text"
                            placeholder="e.g. ₹25L – ₹2Cr"
                            value={profileForm.ticket_size}
                            onChange={(e) => setProfileForm((p) => ({ ...p, ticket_size: e.target.value }))}
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#312e81]"
                          />
                        </div>
                      </div>
                    )}

                    {/* MoU Section */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-slate-700">MoU Document (PDF)</label>
                        {(profileTarget.mou_signed_url || profileTarget.mou_file_name) && (
                          <button
                            type="button"
                            disabled={mouViewerLoadingId === profileTarget.id}
                            onClick={() => openMouViewer(profileTarget)}
                            className="text-[#312e81] hover:underline inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {mouViewerLoadingId === profileTarget.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <>
                                <span>{profileTarget.mou_file_name || 'View signed MoU'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <label className="w-full h-9 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer flex items-center justify-between gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {drawerMouFile
                              ? drawerMouFile.name
                              : profileTarget.mou_file_name
                              ? 'Replace MoU PDF'
                              : 'Upload signed MoU PDF'}
                          </span>
                        </span>
                        {drawerMouFile && (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.preventDefault();
                              setDrawerMouFile(null);
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          onChange={(e) => setDrawerMouFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Linked Startups Section */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-slate-700">
                          Linked startups ({profileTarget.matched_startups?.length || 0})
                        </label>
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={drawerStartupSearch}
                          onChange={(e) => setDrawerStartupSearch(e.target.value)}
                          placeholder="Search startups to link or unlink..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 focus:outline-none focus:border-[#312e81]"
                        />
                      </div>
                      <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                        {orgStartups
                          .filter((st) => {
                            const q = drawerStartupSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              st.name.toLowerCase().includes(q) ||
                              (st.sector || '').toLowerCase().includes(q)
                            );
                          })
                          .map((st) => {
                            const isLinked = (profileTarget.matched_startups || []).includes(st.id);
                            const busy = linkBusyId === st.id;
                            return (
                              <div key={st.id} className="px-3 py-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-medium text-slate-800 truncate">{st.name}</p>
                                  {(st.sector || st.stage) && (
                                    <p className="text-[10px] text-slate-500 truncate">
                                      {[st.sector, st.stage].filter(Boolean).join(' · ')}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleStartupLink(profileTarget, st.id, isLinked)}
                                  className={`px-2.5 py-1 rounded-lg font-medium shrink-0 cursor-pointer disabled:opacity-50 ${
                                    isLinked
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : isLinked ? 'Linked' : 'Link'}
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </form>

                  {/* Drawer Footer */}
                  <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-2">
                    {profileTarget.type === 'Investor' ? (
                      <button
                        type="button"
                        disabled={resetBusyId === profileTarget.id}
                        onClick={() => handleResetPassword(profileTarget)}
                        className="h-9 px-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[#312e81] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Reset password</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setProfileTarget(null)}
                        className="h-9 text-xs font-semibold px-4 rounded-xl cursor-pointer"
                      >
                        Close
                      </Button>
                      <Button
                        type="submit"
                        form="collaborator-profile-form"
                        disabled={profileSaving}
                        className="h-9 bg-[#312e81] hover:bg-[#1e1b4b] text-white text-xs font-semibold px-4 rounded-xl cursor-pointer"
                      >
                        {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Profile'}
                      </Button>
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          )}

          {/* Existing PDF Viewer Modal for Signed MoU (view-only, short-lived signed URL) */}
          <FileViewerModal
            isOpen={mouViewer.isOpen}
            onClose={() => setMouViewer((prev) => ({ ...prev, isOpen: false, url: null }))}
            url={mouViewer.url}
            title={mouViewer.title}
            subtitle={mouViewer.subtitle}
            type="pdf"
          />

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
      </DashboardLayout>
    </ProtectedRoute>
  );
}
