'use client';

import React from 'react';
import { Search, Bell } from 'lucide-react';

interface SuperAdminTopHeaderProps {
  title: string;
  subtitle?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  onBellClick?: () => void;
  notificationCount?: number;
  actions?: React.ReactNode;
}

export default function SuperAdminTopHeader({
  title,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  onBellClick,
  notificationCount = 1,
  actions,
}: SuperAdminTopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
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
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {onSearchChange !== undefined && (
            <div className="hidden sm:flex items-center relative w-64 lg:w-80">
              <Search className="absolute left-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full pl-10 pr-4 py-1.5 text-xs bg-slate-50/70 border border-slate-200 rounded-full text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/30 transition"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onBellClick}
            aria-label="Notifications"
            className="relative p-2 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {notificationCount}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2.5 pl-1">
            <div className="w-8 h-8 rounded-full bg-slate-200 overflow-hidden border border-slate-300 shrink-0">
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
                alt="Root Admin"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="hidden md:block text-xs font-semibold text-slate-800">
              Admin
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
