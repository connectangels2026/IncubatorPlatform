'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Bell, ChevronDown, User, KeyRound, LogOut, Shield } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';

interface SuperAdminTopHeaderProps {
  title?: string;
  subtitle?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  onBellClick?: () => void;
  notificationCount?: number;
  actions?: React.ReactNode;
}

interface SuperAdminProfile {
  fullName: string;
  email: string;
  avatarUrl: string;
  role: string;
}

const PROFILE_CACHE_KEY = 'sa_topbar_profile_v1';
let memoryProfileCache: SuperAdminProfile | null = null;

function readCachedProfile(): SuperAdminProfile | null {
  try {
    const raw = sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.fullName === 'string') {
      return {
        fullName: parsed.fullName,
        email: typeof parsed.email === 'string' ? parsed.email : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
        role: typeof parsed.role === 'string' ? parsed.role : 'Super Admin',
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedProfile(next: SuperAdminProfile | null) {
  memoryProfileCache = next;
  try {
    if (next) {
      sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(next));
    } else {
      sessionStorage.removeItem(PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export default function SuperAdminTopHeader({
  title,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Global search...',
  onBellClick,
  notificationCount = 1,
  actions,
}: SuperAdminTopHeaderProps) {
  const router = useRouter();
  const [globalQuery, setGlobalQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [profile, setProfile] = useState<SuperAdminProfile | null>(() => memoryProfileCache);

  useEffect(() => {
    let active = true;
    const cached = readCachedProfile();
    if (cached && active) {
      memoryProfileCache = cached;
      setProfile(cached);
    }

    async function loadSessionProfile() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          writeCachedProfile(null);
          if (active) setProfile(null);
          return;
        }
        const sessionEmail = (session.user.email || '').toLowerCase().trim();
        if (cached && cached.email && cached.email.toLowerCase().trim() !== sessionEmail) {
          writeCachedProfile(null);
          if (active) setProfile(null);
        }

        const headers: Record<string, string> = {};
        if (session.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
        const res = await fetch('/api/v1/super-admin/profile', { headers });
        if (res.ok) {
          const json = await res.json();
          if (active && json?.data) {
            const nextProfile: SuperAdminProfile = {
              fullName: json.data.full_name || session.user.user_metadata?.full_name || 'Super Admin',
              email: json.data.email || session.user.email || '',
              avatarUrl: json.data.avatar_url || '',
              role: json.data.role || 'Super Admin',
            };
            writeCachedProfile(nextProfile);
            setProfile(nextProfile);
            return;
          }
        }
        if (active) {
          const fallbackProfile: SuperAdminProfile = {
            fullName: session.user.user_metadata?.full_name || 'Super Admin',
            email: session.user.email || '',
            avatarUrl: '',
            role: 'Super Admin',
          };
          writeCachedProfile(fallbackProfile);
          setProfile(fallbackProfile);
        }
      } catch {
        // ignore
      }
    }
    loadSessionProfile();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const handleGlobalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSearchChange && globalQuery.trim()) {
      router.push(`/super-admin/organizations?search=${encodeURIComponent(globalQuery.trim())}`);
    }
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    writeCachedProfile(null);
    setProfile(null);
    await supabase.auth.signOut().catch(() => {});
    router.replace('/super-admin/login');
  };

  const displayName = profile
    ? profile.fullName.replace(/\s*\([^)]*\)\s*$/, '').trim() || profile.fullName
    : '';
  const initial = displayName ? displayName.charAt(0).toUpperCase() : '';

  return (
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {title ? (
            <>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate leading-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && <div className="shrink-0">{actions}</div>}
            </>
          ) : (
            <form onSubmit={handleGlobalSubmit} className="hidden sm:flex items-center relative w-72 lg:w-96">
              <Search className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={onSearchChange ? (searchValue ?? '') : globalQuery}
                onChange={(e) =>
                  onSearchChange ? onSearchChange(e.target.value) : setGlobalQuery(e.target.value)
                }
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full h-9 pl-10 pr-4 text-xs bg-slate-50/70 border border-slate-200 rounded-full text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#28227A] focus-visible:ring-2 focus-visible:ring-[#28227A]/20 transition"
              />
            </form>
          )}
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {title && onSearchChange !== undefined && (
            <div className="hidden sm:flex items-center relative w-64 lg:w-80">
              <Search className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full h-9 pl-10 pr-4 text-xs bg-slate-50/70 border border-slate-200 rounded-full text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#28227A] focus-visible:ring-2 focus-visible:ring-[#28227A]/20 transition"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onBellClick}
            aria-label="Notifications"
            className="relative p-2 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] transition cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {notificationCount}
              </span>
            )}
          </button>

          {/* Profile Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28227A] ${
                menuOpen
                  ? 'border-slate-300 bg-slate-100'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              {!profile ? (
                <>
                  <div className="w-7 h-7 rounded-full bg-slate-200 animate-pulse shrink-0" />
                  <span className="hidden md:flex items-center gap-1.5 whitespace-nowrap">
                    <span className="h-3 w-16 rounded bg-slate-200 animate-pulse" />
                    <span className="h-4 w-16 rounded-md bg-slate-100 animate-pulse" />
                  </span>
                </>
              ) : (
                <>
                  <div className="w-7 h-7 rounded-full bg-slate-200 overflow-hidden border border-slate-300 shrink-0 flex items-center justify-center">
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-600">{initial}</span>
                    )}
                  </div>
                  <span className="hidden md:flex items-center gap-1.5 whitespace-nowrap">
                    <span className="text-xs font-semibold text-slate-800">
                      {displayName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-[#28227A] border border-indigo-200/70 text-[10px] font-medium leading-none">
                      {profile.role}
                    </span>
                  </span>
                </>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-lg py-2 z-50 text-xs"
              >
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-3">
                  {!profile ? (
                    <>
                      <div className="w-9 h-9 rounded-full bg-slate-200 animate-pulse shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="h-3 w-24 rounded bg-slate-200 animate-pulse" />
                        <div className="h-2.5 w-32 rounded bg-slate-100 animate-pulse" />
                      </div>
                    </>
                  ) : (
                    <>
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={displayName}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center font-semibold text-slate-600">
                          {initial}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 truncate">{displayName}</p>
                        {profile.email && (
                          <p className="text-[11px] text-slate-400 truncate">{profile.email}</p>
                        )}
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-indigo-50 text-[#28227A] border border-indigo-200 text-[10px] font-semibold">
                          <Shield className="w-2.5 h-2.5" />
                          {profile.role}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push('/super-admin/profile');
                    }}
                    className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:bg-slate-50"
                  >
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>My Profile</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push('/super-admin/profile#password');
                    }}
                    className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 font-medium flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:bg-slate-50"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    <span>Change Password</span>
                  </button>
                </div>

                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="w-full px-4 py-2 text-left text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:bg-rose-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
