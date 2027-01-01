'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Loader2 } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { useAuth } from '@/frontend/context/AuthContext';
import {
  makeIncubatorCacheKey,
  readIncubatorCache,
  useIncubatorCachedFetch,
  useIncubatorHydrated,
} from '@/frontend/lib/incubatorCache';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  is_read?: boolean;
  created_at?: string;
}

interface NotificationPayload {
  items: NotificationItem[];
  unreadCount: number;
}

export const NotificationBell: React.FC = () => {
  const { user, organization } = useAuth();
  const cacheUserId = user?.id;
  const cacheOrgId =
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== 'undefined' ? localStorage.getItem('org_id') : null) ||
    '';
  const hydrated = useIncubatorHydrated();
  const cached =
    hydrated && cacheUserId && cacheOrgId
      ? readIncubatorCache<NotificationPayload>(
          makeIncubatorCacheKey(cacheUserId, cacheOrgId, 'notifications', 'bell')
        )
      : null;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>(cached?.data?.items || []);
  const [unreadCount, setUnreadCount] = useState(cached?.data?.unreadCount || 0);
  const [loading, setLoading] = useState(!cached);
  const ref = useRef<HTMLDivElement>(null);

  const notificationsSync = useIncubatorCachedFetch<NotificationPayload>({
    userId: cacheUserId,
    orgId: cacheOrgId,
    resource: 'notifications',
    variant: 'bell',
    fetcher: async () => {
      const res = await apiClient.get('/notifications?is_read=false&limit=10');
      const list: NotificationItem[] = Array.isArray(res.data?.data) ? res.data.data : [];
      return {
        items: list,
        unreadCount: typeof res.data?.unread_count === 'number' ? res.data.unread_count : list.length,
      };
    },
    onData: (payload) => {
      setItems(payload.items);
      setUnreadCount(payload.unreadCount);
      setLoading(false);
    },
  });

  const fetchUnread = () => notificationsSync.refresh();

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const markAsRead = async (id: string) => {
    try {
      await apiClient.put(`/notifications/${id}/read`, { is_read: true });
      const nextItems = items.filter((n) => n.id !== id);
      const nextCount = Math.max(0, unreadCount - 1);
      setItems(nextItems);
      setUnreadCount(nextCount);
      notificationsSync.saveToCache({ items: nextItems, unreadCount: nextCount });
    } catch {
      // Ignore error
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchUnread();
        }}
        className="relative p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl py-2 z-50">
          <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Unread notifications</span>
            <span className="text-[11px] text-slate-500">{unreadCount} unread</span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">No unread notifications</div>
            ) : (
              items.map((n) => (
                <div key={n.id} className="px-4 py-2.5 hover:bg-slate-50 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{n.title}</p>
                    <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{n.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markAsRead(n.id)}
                    title="Mark as read"
                    className="p-1 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
