'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/backend/lib/supabase';
import { signIn, signUp as apiSignUp, signOut as apiSignOut, refreshToken as apiRefreshToken } from '@/backend/services/auth';
import type { User, Session } from '@supabase/supabase-js';
import { clearAllIncubatorCaches } from '@/frontend/lib/incubatorCache';
import { clearTokens as clearLegacyTokens } from '@/frontend/lib/apiClient';

export interface Organization {
  id: string;
  slug: string;
  name: string;
  founder_name?: string;
  founder_email?: string;
  logo_url?: string;
  subscription_tier?: string | null;
  billing_cycle?: string | null;
  subscription_status?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  organization: Organization | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string; code?: string; organization?: Organization; user?: any; next_step?: string; redirect_to?: string }>;
  signup: (founder_name: string, email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  clearError: () => void;
  refreshOrg: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const meInFlightRef = React.useRef<Promise<void> | null>(null);
  const initStartedRef = React.useRef(false);

  const clearAllClientAuthState = () => {
    setUser(null);
    setSession(null);
    setOrganization(null);
    if (typeof window === 'undefined') return;

    // Every key the app writes to prove/refresh a session must go, otherwise
    // stale leftovers re-hydrate the "logged in" state on the next page visit.
    const authKeys = [
      'access_token',
      'token',
      'auth_token',
      'token_expires_at',
      'user_role',
      'org_id',
      'org_founder_name',
      'org_name',
      'org_tier',
      'org_billing_cycle',
      'startup_track',
      'user_email',
      'last_applicant_email',
      'last_application_id',
      'incubator_notification_prefs',
      'founder_startups_count',
      'selected_startup_id',
      'selected_startup_name',
      'selected_program_type',
    ];
    for (const key of authKeys) {
      localStorage.removeItem(key);
    }
    try {
      sessionStorage.clear();
    } catch {
      // ignore
    }
    clearLegacyTokens();
    clearAllIncubatorCaches();

    // Supabase also persists session blobs under sb-<project-ref>-* keys.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-')) {
        localStorage.removeItem(key);
      }
    }

    // Non-httpOnly auth cookies the client is allowed to touch.
    const cookieAuthKeys = ['access_token', 'token', 'auth_token', 'refresh_token', 'sb-access-token'];
    for (const key of cookieAuthKeys) {
      document.cookie = `${key}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    }
  };

  const trySilentRefresh = async (): Promise<Session | null> => {
    try {
      const { data, error: refreshErr } = await supabase.auth.refreshSession();
      if (!refreshErr && data?.session?.access_token) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('access_token', data.session.access_token);
        }
        return data.session;
      }
    } catch {
      // fall through to server cookie refresh
    }

    try {
      const rRes = await fetch('/api/v1/auth/refresh-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (rRes.ok) {
        const rData = await rRes.json();
        if (rData?.session?.access_token && rData?.session?.refresh_token) {
          const { data: synced } = await supabase.auth.setSession({
            access_token: String(rData.session.access_token),
            refresh_token: String(rData.session.refresh_token),
          });
          if (synced?.session?.access_token) {
            if (typeof window !== 'undefined') {
              localStorage.setItem('access_token', synced.session.access_token);
            }
            return synced.session;
          }
        }
      }
    } catch {
      // ignore
    }
    return null;
  };

  const fetchUserOrg = async (
    token?: string,
    retried = false
  ): Promise<'ok' | 'unauthorized' | 'blocked' | 'error'> => {
    if (meInFlightRef.current && !retried) {
      await meInFlightRef.current;
      return 'ok';
    }
    let outcome: 'ok' | 'unauthorized' | 'blocked' | 'error' = 'error';
    const run = (async () => {
      try {
        const authToken = token || session?.access_token;
        if (!authToken) {
          outcome = 'unauthorized';
          return;
        }

        const res = await fetch('/api/v1/auth/me', {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
          cache: 'no-store',
        });
        if (res.status === 401) {
          if (!retried) {
            const refreshed = await trySilentRefresh();
            if (refreshed?.access_token) {
              setSession(refreshed);
              meInFlightRef.current = null;
              outcome = await fetchUserOrg(refreshed.access_token, true);
              return;
            }
          }
          await supabase.auth.signOut().catch(() => {});
          clearAllClientAuthState();
          outcome = 'unauthorized';
          return;
        }
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          if (errData?.code === 'ORG_BLOCKED') {
            await supabase.auth.signOut().catch(() => {});
            clearAllClientAuthState();
            if (typeof window !== 'undefined') {
              window.location.href = `/login?error=${encodeURIComponent(
                errData.error || 'Your organization has been blocked. Please contact support.'
              )}`;
            }
            outcome = 'blocked';
            return;
          }
        }
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser((prev) => ({ ...(prev ?? {}), ...data.user }) as any);
            if (typeof window !== 'undefined' && data.user.role) {
              localStorage.setItem('user_role', data.user.role);
            }
          }
          if (data.organization) {
            setOrganization(data.organization);
            if (typeof window !== 'undefined') {
              localStorage.setItem('org_id', data.organization.id);
              if (data.organization.founder_name) {
                localStorage.setItem('org_founder_name', data.organization.founder_name);
              }
              if (data.organization.name) {
                localStorage.setItem('org_name', data.organization.name);
              }
              if (data.organization.subscription_tier) {
                localStorage.setItem('org_tier', data.organization.subscription_tier);
              }
              if (data.organization.billing_cycle) {
                localStorage.setItem('org_billing_cycle', data.organization.billing_cycle);
              }
            }
          }
          outcome = 'ok';
        }
      } catch {
        // Network error — keep existing verified state only if already set
        outcome = 'error';
      } finally {
        meInFlightRef.current = null;
      }
    })();
    meInFlightRef.current = run;
    await run;
    return outcome;
  };

  useEffect(() => {
    let active = true;

    const hasPossibleStoredSession = (): boolean => {
      if (typeof window === 'undefined') return false;
      try {
        if (localStorage.getItem('access_token')) return true;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('sb-')) return true;
        }
        return /(?:^|;\s*)(refresh_token|sb-access-token|access_token)=/.test(document.cookie);
      } catch {
        return false;
      }
    };

    // 1. Initial Session Load (verify with /api/v1/auth/me before trusting cached tokens)
    const initAuth = async () => {
      if (initStartedRef.current) return;
      initStartedRef.current = true;
      try {
        const { data: { session: initialSession }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (!initialSession?.access_token) {
          if (!hasPossibleStoredSession()) {
            clearAllClientAuthState();
            return;
          }
          const refreshed = await trySilentRefresh();
          if (!refreshed?.access_token) {
            clearAllClientAuthState();
            return;
          }
          const status = await fetchUserOrg(refreshed.access_token, true);
          if (!active || status === 'unauthorized' || status === 'blocked') return;
          if (status === 'ok') {
            setSession(refreshed);
            setUser((prev) => (prev ? ({ ...refreshed.user, ...prev } as any) : refreshed.user));
          } else {
            clearAllClientAuthState();
          }
          return;
        }

        const status = await fetchUserOrg(initialSession.access_token);
        if (!active) return;

        if (status === 'unauthorized' || status === 'blocked') {
          return;
        }

        if (status === 'ok') {
          setSession(initialSession);
          setUser((prev) => (prev ? ({ ...initialSession.user, ...prev } as any) : initialSession.user));
          if (typeof window !== 'undefined') {
            localStorage.setItem('access_token', initialSession.access_token);
          }
        } else {
          // Transient error fetching /auth/me: don't blindly flash logged-in state
          clearAllClientAuthState();
        }
      } catch (err: any) {
        console.error('Session load error:', err.message);
        clearAllClientAuthState();
      } finally {
        if (active) setIsLoading(false);
      }
    };

    initAuth();

    // 2. Auth State Change Listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        if (event === 'INITIAL_SESSION') return;

        if (event === 'SIGNED_OUT' || !currentSession?.access_token) {
          clearAllClientAuthState();
          if (active) setIsLoading(false);
          return;
        }

        setSession(currentSession);
        setUser(currentSession.user);
        if (typeof window !== 'undefined') {
          localStorage.setItem('access_token', currentSession.access_token);
        }
        if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
          const status = await fetchUserOrg(currentSession.access_token);
          if (status === 'unauthorized' || status === 'blocked') {
            if (active) setIsLoading(false);
            return;
          }
        }
        if (active) setIsLoading(false);
      }
    );

    // 3. Global 401 listener dispatched by API clients
    const onUnauthorized = () => {
      supabase.auth.signOut().catch(() => {});
      clearAllClientAuthState();
      if (active) setIsLoading(false);
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);

    // 4. Silent refresh when tab becomes visible again (prevents idle logouts)
    const onVisibilityChange = async () => {
      if (document.visibilityState !== 'visible' || !active) return;
      try {
        const { data: { session: current } } = await supabase.auth.getSession();
        const expiresAtMs = current?.expires_at ? current.expires_at * 1000 : 0;
        const needsRefresh = !current?.access_token || (expiresAtMs > 0 && expiresAtMs - Date.now() < 5 * 60 * 1000);
        if (needsRefresh) {
          if (!current?.access_token && !hasPossibleStoredSession()) return;
          const refreshed = await trySilentRefresh();
          if (active && refreshed?.access_token) {
            setSession(refreshed);
            setUser((prev) => (prev ? ({ ...refreshed.user, ...prev } as any) : refreshed.user));
          }
        } else if (active && current.access_token) {
          localStorage.setItem('access_token', current.access_token);
          setSession(current);
        }
      } catch {
        // ignore transient visibility refresh errors
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      initStartedRef.current = false;
      subscription.unsubscribe();
      window.removeEventListener('auth:unauthorized', onUnauthorized);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // 3. Auto-refresh token 5 mins before expiry
  useEffect(() => {
    if (!session?.expires_at) return;

    const expiresAt = session.expires_at * 1000;
    const fiveMinutes = 5 * 60 * 1000;
    const refreshTime = expiresAt - Date.now() - fiveMinutes;

    if (refreshTime <= 0) {
      if (session.refresh_token) {
        apiRefreshToken(session.refresh_token);
      }
      return;
    }

    const timer = setTimeout(() => {
      if (session?.refresh_token) {
        apiRefreshToken(session.refresh_token);
      }
    }, refreshTime);

    return () => clearTimeout(timer);
  }, [session]);

  const login = async (email: string, password?: string) => {
    setError(null);
    setIsLoading(true);
    setOrganization(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('user_role');
      localStorage.removeItem('org_id');
      localStorage.removeItem('org_founder_name');
      localStorage.removeItem('org_name');
      localStorage.removeItem('startup_track');
      localStorage.removeItem('access_token');
      localStorage.removeItem('selected_startup_id');
      localStorage.removeItem('selected_startup_name');
      localStorage.removeItem('founder_startups_count');
    }
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        // The API verified the credentials but the user still needs to pick a
        // role. Establish the browser session so /auth/choose-role can call
        // the protected choose-role endpoint.
        if (data.code === 'ROLE_NOT_SELECTED') {
          if (data.session?.access_token && data.session?.refresh_token) {
            if (typeof window !== 'undefined') {
              localStorage.setItem('access_token', data.session.access_token);
            }
            await supabase.auth.setSession({
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
            });
          } else if (password) {
            const { error: sessionError } = await supabase.auth.signInWithPassword({ email, password });
            if (sessionError) {
              return {
                success: false,
                error: 'Please sign in again to select your role.',
                code: 'SESSION_FAILED',
                organization: data.organization,
              };
            }
          }
        }

        return {
          success: false,
          error: data.error || 'Failed to login',
          code: data.code,
          organization: data.organization,
          next_step: data.next_step,
        };
      }

      // Populate localStorage before setSession so onAuthStateChange sees the cached role
      // and avoids firing a redundant /api/v1/auth/me round-trip during login.
      if (typeof window !== 'undefined') {
        if (data.user?.role) {
          localStorage.setItem('user_role', data.user.role);
        }
        if (data.organization?.id) {
          localStorage.setItem('org_id', data.organization.id);
        } else if (data.accepted_organization_id) {
          localStorage.setItem('org_id', data.accepted_organization_id);
        }
        if (data.organization?.founder_name) {
          localStorage.setItem('org_founder_name', data.organization.founder_name);
        }
        if (data.organization?.name) {
          localStorage.setItem('org_name', data.organization.name);
        }
        if (data.organization?.subscription_tier) {
          localStorage.setItem('org_tier', data.organization.subscription_tier);
        }
        if (data.organization?.billing_cycle) {
          localStorage.setItem('org_billing_cycle', data.organization.billing_cycle);
        }
      }

      // Keep the browser Supabase client in sync with the API session so
      // protected routes and client-side queries can authenticate.
      if (data.session?.access_token && data.session?.refresh_token) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('access_token', data.session.access_token);
        }
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      } else if (password) {
        const { error: sessionError } = await supabase.auth.signInWithPassword({ email, password });
        if (sessionError) {
          return {
            success: false,
            error: 'Could not start your session. Please try again.',
            code: 'SESSION_FAILED',
          };
        }
      }

      setUser(data.user || null);
      setOrganization(data.organization || null);

      return {
        success: true,
        organization: data.organization,
        user: data.user,
        next_step: data.next_step,
        redirect_to: data.redirect_to,
      };
    } catch (err: any) {
      const msg = err.message || 'Failed to login';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (founder_name: string, email: string, password: string) => {
    setError(null);
    setIsLoading(true);
    setOrganization(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('user_role');
      localStorage.removeItem('org_id');
      localStorage.removeItem('org_founder_name');
      localStorage.removeItem('org_name');
      localStorage.removeItem('startup_track');
      localStorage.removeItem('access_token');
      localStorage.removeItem('selected_startup_id');
      localStorage.removeItem('selected_startup_name');
      localStorage.removeItem('founder_startups_count');
    }
    try {
      const res = await fetch('/api/v1/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ founder_name, email, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to sign up');
      }

      // Sync browser Supabase session cleanly
      if (data.session?.access_token && data.session?.refresh_token) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('access_token', data.session.access_token);
        }
        const { data: setSessData, error: setSessError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (setSessError || !setSessData?.session) {
          return {
            success: false,
            error: 'Account created, but session could not be initialized. Please sign in.',
          };
        }
        setSession(setSessData.session);
        setUser(setSessData.user);
        return { success: true };
      }

      if (data.requires_email_verification) {
        const msg =
          data.message ||
          'Account created! Please check your email to confirm your account, then sign in.';
        setError(msg);
        return { success: false, error: msg };
      }

      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
      });
      if (signInError || !signInData?.session) {
        const errLower = (signInError?.message || '').toLowerCase();
        const msg =
          errLower.includes('confirm') || errLower.includes('verified')
            ? 'Account created! Please check your email to confirm your account, then sign in.'
            : signInError?.message || 'Account created, but auto sign-in failed. Please sign in.';
        setError(msg);
        return { success: false, error: msg };
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('access_token', signInData.session.access_token);
      }
      setSession(signInData.session);
      setUser(signInData.user);

      return { success: true };
    } catch (err: any) {
      const msg = err.message || 'Failed to sign up';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      const token =
        session?.access_token ||
        (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null);

      // 1. Hit the backend so the access token is blacklisted in Redis and the
      //    server-side Supabase session is torn down (cookie clearing happens there too).
      //    Do this FIRST and await it before touching client state so a slow
      //    network can never leave the client in a half-logged-out state.
      try {
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
      } catch (err) {
        console.warn('Backend logout blacklist failed, continuing with client cleanup:', err);
      }

      // 2. Tear down the client Supabase session.
      try {
        await apiSignOut();
      } catch (err) {
        console.warn('Supabase client signOut failed, continuing with client cleanup:', err);
      }

      // 3. Clear every client-side trace of the session (state, localStorage, cookies).
      clearAllClientAuthState();

      router.push('/login');
    } catch (err: any) {
      console.error('Logout error:', err.message);
      // Even on unexpected failure, make sure no auth trace survives locally.
      clearAllClientAuthState();
      router.push('/login');
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = () => setError(null);
  const refreshOrg = async () => {
    await fetchUserOrg();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        organization,
        isLoading,
        error,
        login,
        signup,
        logout,
        clearError,
        refreshOrg,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
