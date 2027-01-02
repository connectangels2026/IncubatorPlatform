'use client';

import React, { useEffect } from 'react';
import { X, Star, Calendar, Clock, Link2, ExternalLink, Mail, CheckCircle2 } from 'lucide-react';
import { ALL_DAYS, DayAvailability, DayKey, HoursSummary } from '@/shared/mentorAvailability';

export interface MentorDrawerData {
  id: string;
  name: string;
  role: string;
  company: string;
  email: string;
  avatar?: string;
  bio?: string;
  mentorType?: string;
  expertise: Array<{ name: string; type: string }>;
  rating: number;
  reviewsCount: number;
  reviews?: Array<{ rating: number; comment?: string; date?: string }>;
  availability: string;
  availStatus: 'Available' | 'Booked' | 'Deactivated';
  active: boolean;
  timezone?: string;
  sessionDuration?: number;
  bufferMinutes?: number;
  monthlyTargetHours?: number;
  weeklyTargetHours?: number;
  weeklySummary?: HoursSummary;
  monthlySummary?: HoursSummary;
  weeklyRanges?: Partial<Record<DayKey, DayAvailability>>;
  upcomingSessions?: Array<{ id: string; date: string; startTime: string; endTime?: string; title?: string; status: string }>;
  matchedStartups: string[];
  linkedinUrl?: string;
}

interface MentorProfileDrawerProps {
  mentor: MentorDrawerData | null;
  onClose: () => void;
}

export const MentorProfileDrawer: React.FC<MentorProfileDrawerProps> = ({ mentor, onClose }) => {
  useEffect(() => {
    if (!mentor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mentor, onClose]);

  if (!mentor) return null;

  const initials = (mentor.name || 'M')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const weeklyRanges = mentor.weeklyRanges || {};
  const upcoming = mentor.upcomingSessions || [];
  const reviews = mentor.reviews || [];

  return (
    <div className="fixed inset-0 z-[110] overflow-hidden" role="dialog" aria-modal="true" aria-label={`${mentor.name} profile`}>
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-2xs transition-opacity animate-in fade-in"
      />
      <div className="fixed inset-y-0 right-0 flex max-w-full w-full sm:w-auto z-10 pointer-events-auto">
        <aside className="w-full sm:w-[440px] max-w-full bg-white border-l border-slate-200 shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-200">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {mentor.avatar ? (
                <img src={mentor.avatar} alt={mentor.name} className="w-11 h-11 rounded-full object-cover ring-1 ring-slate-200 shrink-0" />
              ) : (
                <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-slate-200 flex items-center justify-center text-sm font-semibold shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">{mentor.name}</h2>
                  {mentor.active && <CheckCircle2 className="w-3.5 h-3.5 text-[#312e81] shrink-0" />}
                </div>
                <p className="text-xs text-slate-500 truncate">
                  {mentor.role} @ <span className="text-slate-700 font-medium">{mentor.company}</span>
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    {mentor.mentorType === 'SME' ? 'SME' : 'General'}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${
                      mentor.availStatus === 'Available'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : mentor.availStatus === 'Booked'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {mentor.availability}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close mentor drawer"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
            {/* Profile */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Profile</h3>
              {mentor.bio ? (
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{mentor.bio}</p>
              ) : (
                <p className="text-slate-400 italic">No bio added yet.</p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
                {mentor.email && (
                  <span className="inline-flex items-center gap-1 truncate max-w-full">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{mentor.email}</span>
                  </span>
                )}
                {mentor.linkedinUrl && (
                  <a
                    href={mentor.linkedinUrl.startsWith('http') ? mentor.linkedinUrl : `https://${mentor.linkedinUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#312e81] hover:underline"
                  >
                    LinkedIn <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </section>

            {/* Expertise */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Expertise</h3>
              {mentor.expertise.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {mentor.expertise.map((e, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 text-[#312e81] border border-indigo-200 text-[11px]"
                    >
                      {e.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 italic">No expertise tags listed.</p>
              )}
            </section>

            {/* Rating & Reviews */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Rating &amp; Reviews</h3>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {mentor.reviewsCount > 0 ? `${mentor.rating.toFixed(1)} (${mentor.reviewsCount})` : 'No ratings yet'}
                </span>
              </div>
              {reviews.length > 0 ? (
                <div className="space-y-2">
                  {reviews.slice(0, 5).map((r, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {r.rating}/5
                        </span>
                        {r.date && <span className="text-slate-400">{r.date}</span>}
                      </div>
                      {r.comment && <p className="text-slate-600 leading-snug">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 italic">No founder reviews submitted yet.</p>
              )}
            </section>

            {/* Weekly Availability */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Weekly Availability</h3>
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {mentor.timezone || 'Asia/Kolkata'}
                </span>
              </div>
              {(mentor.weeklySummary || mentor.monthlySummary) && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Weekly (Mon–Sun)', s: mentor.weeklySummary },
                    { label: 'Monthly', s: mentor.monthlySummary },
                  ].map(({ label, s }) =>
                    s ? (
                      <div key={label} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-medium text-slate-500 truncate">{label}</span>
                          <span className="text-[10px] font-semibold text-[#312e81]">{s.pct}%</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 tabular-nums">
                          {s.booked} / {s.target} hrs
                        </p>
                        <div className="w-full bg-slate-200/70 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-[#312e81] h-full rounded-full" style={{ width: `${s.pct}%` }} />
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {s.sessions} {s.sessions === 1 ? 'session' : 'sessions'} · {s.remaining}h left
                        </p>
                      </div>
                    ) : null
                  )}
                </div>
              )}
              {(mentor.weeklyTargetHours !== undefined || mentor.sessionDuration) && (
                <p className="text-[11px] text-slate-500">
                  {mentor.weeklyTargetHours ?? 0} hrs target/week
                  {mentor.sessionDuration ? ` · ${mentor.sessionDuration}m slots` : ''}
                  {mentor.bufferMinutes !== undefined ? ` · ${mentor.bufferMinutes}m buffer` : ''}
                </p>
              )}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {ALL_DAYS.map((day) => {
                  const cfg = weeklyRanges[day];
                  const active = Boolean(cfg?.enabled && cfg.ranges && cfg.ranges.length > 0);
                  return (
                    <div key={day} className="px-3 py-1.5 flex items-center justify-between gap-2 bg-white">
                      <span className="font-medium text-slate-700 w-10 shrink-0">{day}</span>
                      {active ? (
                        <span className="text-slate-800 text-right truncate">
                          {cfg!.ranges.map((r) => `${r.start}–${r.end}`).join(', ')}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unavailable</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Upcoming Sessions */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Upcoming Sessions ({upcoming.length})
              </h3>
              {upcoming.length > 0 ? (
                <div className="space-y-2">
                  {upcoming.slice(0, 8).map((s) => (
                    <div key={s.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{s.title || 'Mentorship Session'}</p>
                        <p className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" />
                          {s.date} · {s.startTime}
                          {s.endTime ? `–${s.endTime}` : ''}
                        </p>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full border bg-indigo-50 text-[#312e81] border-indigo-200 capitalize shrink-0">
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 italic">No upcoming sessions scheduled.</p>
              )}
            </section>

            {/* Matched Startups */}
            <section className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Matched Startups ({mentor.matchedStartups.length})
              </h3>
              {mentor.matchedStartups.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {mentor.matchedStartups.map((st, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-medium text-[11px]"
                    >
                      <Link2 className="w-3 h-3 text-slate-400" />
                      {st}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 italic">No active startups paired yet.</p>
              )}
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
};
