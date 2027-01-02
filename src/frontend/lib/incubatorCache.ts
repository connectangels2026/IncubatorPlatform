'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/backend/lib/supabase';

const CACHE_PREFIX = 'arba360:ic:v1:';
export const INCUBATOR_CACHE_TTL_MS = 60 * 1000;
const CHANGE_EVENT = 'arba360:incubator-cache-change';

interface CacheEnvelope<T> {
  data: T;
  ts: number;
}

interface ChangeDetail {
  orgId: string;
  resources?: string[];
}

export function makeIncubatorCacheKey(
  userId: string | null | undefined,
  orgId: string | null | undefined,
  resource: string,
  variant = 'default'
): string {
  return `${CACHE_PREFIX}${userId || 'anon'}:${orgId || 'none'}:${resource}:${variant}`;
}

export interface BasicUserOrgCache {
  userId?: string;
  orgId?: string;
  orgName?: string;
  userEmail?: string;
  userName?: string;
}

const BASIC_META_KEY = `${CACHE_PREFIX}basic_meta`;

export function readBasicUserOrgCache(): BasicUserOrgCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(BASIC_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BasicUserOrgCache;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeBasicUserOrgCache(meta: BasicUserOrgCache): void {
  if (typeof window === 'undefined') return;
  try {
    // Store non-sensitive display metadata only (no tokens, passwords, or document URLs).
    const safe: BasicUserOrgCache = {
      userId: meta.userId,
      orgId: meta.orgId,
      orgName: meta.orgName,
      userEmail: meta.userEmail,
      userName: meta.userName,
    };
    window.sessionStorage.setItem(BASIC_META_KEY, JSON.stringify(safe));
  } catch {
    // ignore
  }
}

export function readIncubatorCache<T>(key: string): CacheEnvelope<T> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== 'number' || parsed.data === undefined) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeIncubatorCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const envelope: CacheEnvelope<T> = { data, ts: Date.now() };
    window.sessionStorage.setItem(key, JSON.stringify(envelope));
  } catch {
    try {
      const keys: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX) && k !== BASIC_META_KEY) keys.push(k);
      }
      keys.sort((a, b) => (readIncubatorCache(a)?.ts || 0) - (readIncubatorCache(b)?.ts || 0));
      for (const k of keys.slice(0, Math.max(1, Math.ceil(keys.length / 2)))) {
        window.sessionStorage.removeItem(k);
      }
      window.sessionStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
    } catch {
      // Storage unavailable or full; skip caching this payload.
    }
  }
}

export function removeIncubatorCache(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function clearAllIncubatorCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    for (const k of keys) window.sessionStorage.removeItem(k);
    // Also clean any legacy localStorage cache entries
    const legacy: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) legacy.push(k);
    }
    for (const k of legacy) window.localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

export function removeIncubatorCachesByResource(
  userId: string | null | undefined,
  orgId: string | null | undefined,
  resources: string[]
): void {
  if (typeof window === 'undefined' || !userId || !orgId) return;
  const scope = `${CACHE_PREFIX}${userId}:${orgId}:`;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(scope) && resources.some((r) => k.slice(scope.length).startsWith(`${r}:`))) {
        keys.push(k);
      }
    }
    for (const k of keys) window.sessionStorage.removeItem(k);
  } catch {
    // ignore
  }
}

export function notifyIncubatorChange(orgId: string, resources?: string | string[]): void {
  if (typeof window === 'undefined' || !orgId) return;
  const list = resources ? (Array.isArray(resources) ? resources : [resources]) : ['all'];
  window.dispatchEvent(
    new CustomEvent<ChangeDetail>(CHANGE_EVENT, { detail: { orgId, resources: list } })
  );
}

export function useIncubatorChange(
  orgId: string | null | undefined,
  resources: string[],
  onChanged: () => void,
  debounceMs = 200
): void {
  const callbackRef = useRef(onChanged);
  callbackRef.current = onChanged;
  const resourcesKey = resources.join(',');

  useEffect(() => {
    if (!orgId || typeof window === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resourcesList = resourcesKey.split(',');
    const handleChange = (e: Event) => {
      const detail = (e as CustomEvent<ChangeDetail>).detail;
      if (!detail || detail.orgId !== orgId) return;
      const changed = detail.resources || ['all'];
      if (!changed.includes('all') && !changed.some((r) => resourcesList.includes(r))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => callbackRef.current(), debounceMs);
    };
    window.addEventListener(CHANGE_EVENT, handleChange);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(CHANGE_EVENT, handleChange);
    };
  }, [orgId, resourcesKey, debounceMs]);
}

export function useIncubatorHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}

export interface UseIncubatorCachedFetchOptions<T> {
  userId: string | null | undefined;
  orgId: string | null | undefined;
  resource: string;
  variant?: string;
  fetcher: () => Promise<T>;
  onData: (data: T) => void;
  enabled?: boolean;
  ttlMs?: number;
}

export function useIncubatorCachedFetch<T>({
  userId,
  orgId,
  resource,
  variant = 'default',
  fetcher,
  onData,
  enabled = true,
  ttlMs = INCUBATOR_CACHE_TTL_MS,
}: UseIncubatorCachedFetchOptions<T>) {
  const key = userId && orgId && enabled ? makeIncubatorCacheKey(userId, orgId, resource, variant) : '';
  const fetcherRef = useRef(fetcher);
  const onDataRef = useRef(onData);
  fetcherRef.current = fetcher;
  onDataRef.current = onData;

  const [initialCache] = useState(() => (key ? readIncubatorCache<T>(key) : null));
  const [isSyncing, setIsSyncing] = useState(false);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const sync = useCallback(
    async (silent: boolean) => {
      if (!key) return;
      if (inFlightRef.current) return inFlightRef.current;
      if (!silent) setIsSyncing(true);
      const task = (async () => {
        try {
          const fresh = await fetcherRef.current();
          writeIncubatorCache(key, fresh);
          onDataRef.current(fresh);
        } catch (err) {
          console.warn(`[incubator-cache] sync failed for ${resource}:`, err);
        } finally {
          inFlightRef.current = null;
          setIsSyncing(false);
        }
      })();
      inFlightRef.current = task;
      return task;
    },
    [key, resource]
  );

  useEffect(() => {
    if (!key) return;
    const cached = readIncubatorCache<T>(key) || initialCache;
    if (cached) {
      onDataRef.current(cached.data);
    }
    const isFresh = cached && Date.now() - cached.ts < ttlMs;
    sync(isFresh || Boolean(cached));
  }, [key, sync, ttlMs, initialCache]);

  useEffect(() => {
    if (!key || !orgId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleChange = (e: Event) => {
      const detail = (e as CustomEvent<ChangeDetail>).detail;
      if (!detail || detail.orgId !== orgId) return;
      const resources = detail.resources || ['all'];
      if (!resources.includes('all') && !resources.includes(resource)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        sync(true);
      }, 200);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      const parsed = readIncubatorCache<T>(key);
      if (parsed) onDataRef.current(parsed.data);
    };
    window.addEventListener(CHANGE_EVENT, handleChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(CHANGE_EVENT, handleChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [key, orgId, resource, sync]);

  return {
    key,
    hasCachedData: Boolean(initialCache),
    isSyncing,
    refresh: useCallback(() => sync(true), [sync]),
    saveToCache: useCallback((data: T) => {
      if (key) writeIncubatorCache(key, data);
    }, [key]),
  };
}

const TABLE_RESOURCES: Record<string, string[]> = {
  applications: ['applications', 'notifications', 'stats', 'startups'],
  startups: ['startups', 'stats', 'legal', 'mentors'],
  mentors: ['mentors', 'stats'],
  startup_mentors: ['mentors', 'stats', 'startups'],
  mentorship_sessions: ['mentors', 'stats'],
  notifications: ['notifications'],
  events: ['events'],
  collaborators: ['collaborators'],
  co_incubations: ['co-incubations', 'stats'],
  legal_documents: ['legal'],
  mous: ['co-incubations', 'mous'],
  organizations: ['org-profile', 'notifications'],
};

const ORG_SCOPED_FILTERS: Record<string, string> = {
  applications: 'organization_id',
  startups: 'organization_id',
  mentors: 'organization_id',
  startup_mentors: 'organization_id',
  mentorship_sessions: 'organization_id',
  notifications: 'organization_id',
  events: 'organization_id',
  collaborators: 'organization_id',
  legal_documents: 'incubator_id',
  organizations: 'id',
};

export function useIncubatorRealtime(orgId: string | null | undefined) {
  useEffect(() => {
    if (!orgId || typeof window === 'undefined') return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const pending = new Set<string>();

    const scheduleNotify = (resources: string[]) => {
      for (const r of resources) pending.add(r);
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        notifyIncubatorChange(orgId, Array.from(pending));
        pending.clear();
      }, 300);
    };

    const channel = supabase.channel(`incubator-live-${orgId}`);
    let hasListener = false;

    for (const [table, resources] of Object.entries(TABLE_RESOURCES)) {
      if (table === 'co_incubations') {
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `primary_incubator_id=eq.${orgId}` },
          () => scheduleNotify(resources)
        );
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `co_incubator_id=eq.${orgId}` },
          () => scheduleNotify(resources)
        );
        hasListener = true;
        continue;
      }
      const filterColumn = ORG_SCOPED_FILTERS[table];
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(filterColumn ? { filter: `${filterColumn}=eq.${orgId}` } : {}),
        },
        () => scheduleNotify(resources)
      );
      hasListener = true;
    }

    if (!hasListener) return;
    channel.subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [orgId]);
}
