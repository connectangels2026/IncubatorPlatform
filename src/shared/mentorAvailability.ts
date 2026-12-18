export const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type DayKey = (typeof ALL_DAYS)[number];

export interface TimeRange {
  start: string;
  end: string;
}

export interface DayAvailability {
  enabled: boolean;
  ranges: TimeRange[];
}

export type WeeklyRanges = Record<DayKey, DayAvailability>;

export interface AvailabilityOverride {
  id: string;
  type: 'extra' | 'block' | 'holiday' | 'leave';
  date?: string;
  fromDate?: string;
  toDate?: string;
  dates?: string[];
  start?: string;
  end?: string;
  reason?: string;
}

export function timeToMinutes(t: string): number {
  const [hStr, mStr] = String(t || '00:00').split(':');
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  return h * 60 + m;
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function validateDayRanges(ranges: TimeRange[]): string | null {
  const sorted = [...ranges].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  for (let i = 0; i < sorted.length; i++) {
    const s = timeToMinutes(sorted[i].start);
    const e = timeToMinutes(sorted[i].end);
    if (e <= s) return 'End time must be after start time';
    if (i > 0) {
      const prevE = timeToMinutes(sorted[i - 1].end);
      if (s < prevE) return 'Time ranges cannot overlap';
    }
  }
  return null;
}

export function getDayShortInTimezone(dateStr: string, timezone: string): DayKey {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const wd = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: timezone || 'UTC' });
  const found = ALL_DAYS.find((k) => wd.toLowerCase().startsWith(k.toLowerCase()));
  return found || 'Mon';
}

export function generateSlotsForDate(params: {
  dateStr: string;
  timezone: string;
  weeklyRanges: Partial<Record<string, DayAvailability>>;
  overrides: AvailabilityOverride[];
  durationMin: number;
  bufferMin: number;
  maxPerDay: number;
  bookedSessions: Array<{ scheduled_date: string; start_time: string; end_time: string; status: string }>;
}): TimeRange[] {
  const { dateStr, timezone, weeklyRanges, overrides, durationMin, bufferMin, maxPerDay, bookedSessions } = params;

  const activeBookingsOnDate = bookedSessions.filter(
    (s) =>
      s.scheduled_date === dateStr &&
      ['requested', 'scheduled', 'rescheduled', 'confirmed'].includes(String(s.status || '').toLowerCase())
  );

  if (maxPerDay > 0 && activeBookingsOnDate.length >= maxPerDay) {
    return [];
  }

  // Block / leave / holiday override weekly and extra slots
  const isBlockedFullDay = overrides.some((ov) => {
    if (ov.type === 'leave' && ov.fromDate && ov.toDate) {
      return dateStr >= ov.fromDate && dateStr <= ov.toDate;
    }
    if (ov.type === 'holiday' && Array.isArray(ov.dates)) {
      return ov.dates.includes(dateStr);
    }
    if (ov.type === 'block' && ov.date === dateStr && (!ov.start || !ov.end)) {
      return true;
    }
    return false;
  });

  if (isBlockedFullDay) return [];

  const dayKey = getDayShortInTimezone(dateStr, timezone);
  const dayConfig = weeklyRanges[dayKey];
  const baseRanges: TimeRange[] =
    dayConfig && dayConfig.enabled && Array.isArray(dayConfig.ranges) ? [...dayConfig.ranges] : [];

  for (const ov of overrides) {
    if (ov.type === 'extra' && ov.date === dateStr && ov.start && ov.end) {
      baseRanges.push({ start: ov.start, end: ov.end });
    }
  }

  if (baseRanges.length === 0) return [];

  const blockedRanges = overrides
    .filter((ov) => ov.type === 'block' && ov.date === dateStr && ov.start && ov.end)
    .map((ov) => ({ s: timeToMinutes(ov.start!), e: timeToMinutes(ov.end!) }));

  const step = Math.max(15, durationMin + bufferMin);
  const slots: TimeRange[] = [];
  const seen = new Set<string>();

  for (const r of baseRanges) {
    const rStart = timeToMinutes(r.start);
    const rEnd = timeToMinutes(r.end);
    for (let cursor = rStart; cursor + durationMin <= rEnd; cursor += step) {
      const slotStart = cursor;
      const slotEnd = cursor + durationMin;

      const hitsBlock = blockedRanges.some((b) => slotStart < b.e && slotEnd > b.s);
      if (hitsBlock) continue;

      const hitsBooking = activeBookingsOnDate.some((b) => {
        const bStart = timeToMinutes(b.start_time) - bufferMin;
        const bEnd = timeToMinutes(b.end_time) + bufferMin;
        return slotStart < bEnd && slotEnd > bStart;
      });
      if (hitsBooking) continue;

      const key = `${slotStart}-${slotEnd}`;
      if (!seen.has(key)) {
        seen.add(key);
        slots.push({ start: minutesToTime(slotStart), end: minutesToTime(slotEnd) });
      }
    }
  }

  return slots.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
}
