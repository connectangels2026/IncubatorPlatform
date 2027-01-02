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

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function getNowPartsInTimezone(timezone: string = DEFAULT_TIMEZONE): {
  todayIso: string;
  year: number;
  month: number;
  monthPrefix: string;
} {
  const tz = timezone || DEFAULT_TIMEZONE;
  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: tz });
  const [yStr, mStr] = todayIso.split('-');
  return {
    todayIso,
    year: parseInt(yStr, 10),
    month: parseInt(mStr, 10),
    monthPrefix: todayIso.slice(0, 7),
  };
}

export function normalizeWeeklyRanges(mentor: any): Partial<Record<DayKey, DayAvailability>> {
  const rawRanges = mentor?.availability_ranges || mentor?.availability_json?.availability_ranges;
  if (rawRanges && typeof rawRanges === 'object' && Object.keys(rawRanges).length > 0) {
    const out: Partial<Record<DayKey, DayAvailability>> = {};
    for (const day of ALL_DAYS) {
      const cfg = rawRanges[day];
      if (cfg && typeof cfg === 'object') {
        out[day] = {
          enabled: Boolean(cfg.enabled),
          ranges: Array.isArray(cfg.ranges) ? cfg.ranges.filter((r: any) => r?.start && r?.end) : [],
        };
      }
    }
    return out;
  }

  const legacyGrid = mentor?.availability_json?.weekly_grid;
  const out: Partial<Record<DayKey, DayAvailability>> = {};
  if (legacyGrid && typeof legacyGrid === 'object') {
    for (const day of ALL_DAYS) {
      const arr = legacyGrid[day];
      if (Array.isArray(arr) && arr.length > 0) {
        const ranges: TimeRange[] = [];
        for (const item of arr) {
          if (typeof item === 'string' && item.includes('-')) {
            const [s, e] = item.split('-').map((p) => p.trim().slice(0, 5));
            if (s && e && timeToMinutes(e) > timeToMinutes(s)) ranges.push({ start: s, end: e });
          }
        }
        out[day] = { enabled: ranges.length > 0, ranges };
      } else {
        out[day] = { enabled: false, ranges: [] };
      }
    }
  }
  return out;
}

function mergeMinuteRanges(ranges: Array<{ s: number; e: number }>): Array<{ s: number; e: number }> {
  const valid = ranges.filter((r) => r.e > r.s).sort((a, b) => a.s - b.s);
  const merged: Array<{ s: number; e: number }> = [];
  for (const r of valid) {
    const last = merged[merged.length - 1];
    if (!last || r.s > last.e) merged.push({ s: r.s, e: r.e });
    else if (r.e > last.e) last.e = r.e;
  }
  return merged;
}

function subtractBlockedRanges(
  base: Array<{ s: number; e: number }>,
  blocks: Array<{ s: number; e: number }>
): Array<{ s: number; e: number }> {
  if (blocks.length === 0) return base;
  let current = base;
  for (const b of blocks) {
    const next: Array<{ s: number; e: number }> = [];
    for (const r of current) {
      if (b.e <= r.s || b.s >= r.e) {
        next.push(r);
      } else {
        if (b.s > r.s) next.push({ s: r.s, e: b.s });
        if (b.e < r.e) next.push({ s: b.e, e: r.e });
      }
    }
    current = next;
  }
  return current;
}

export function getCurrentWeekDates(
  timezone: string = DEFAULT_TIMEZONE,
  referenceDateIso?: string
): { weekDates: string[]; weekStart: string; weekEnd: string } {
  const tz = timezone || DEFAULT_TIMEZONE;
  const anchorIso = referenceDateIso || getNowPartsInTimezone(tz).todayIso;
  const [y, m, d] = anchorIso.split('-').map(Number);
  const anchor = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const dow = anchor.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const weekDates: string[] = [];

  for (let offset = 0; offset < 7; offset++) {
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + diffToMonday + offset, 12, 0, 0));
    weekDates.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
    );
  }

  return {
    weekDates,
    weekStart: weekDates[0],
    weekEnd: weekDates[6],
  };
}

function computeTargetHoursForDates(
  dates: string[],
  timezone: string,
  weeklyRanges: Partial<Record<string, DayAvailability>>,
  overrides: AvailabilityOverride[]
): number {
  let totalMinutes = 0;

  for (const dateStr of dates) {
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
    if (isBlockedFullDay) continue;

    const dayKey = getDayShortInTimezone(dateStr, timezone);
    const dayCfg = weeklyRanges[dayKey];
    const raw: Array<{ s: number; e: number }> = [];
    if (dayCfg?.enabled && Array.isArray(dayCfg.ranges)) {
      for (const r of dayCfg.ranges) {
        raw.push({ s: timeToMinutes(r.start), e: timeToMinutes(r.end) });
      }
    }
    for (const ov of overrides) {
      if (ov.type === 'extra' && ov.date === dateStr && ov.start && ov.end) {
        raw.push({ s: timeToMinutes(ov.start), e: timeToMinutes(ov.end) });
      }
    }
    if (raw.length === 0) continue;

    const merged = mergeMinuteRanges(raw);
    const blocks = mergeMinuteRanges(
      overrides
        .filter((ov) => ov.type === 'block' && ov.date === dateStr && ov.start && ov.end)
        .map((ov) => ({ s: timeToMinutes(ov.start!), e: timeToMinutes(ov.end!) }))
    );
    const effective = subtractBlockedRanges(merged, blocks);
    for (const r of effective) totalMinutes += r.e - r.s;
  }

  return Number((totalMinutes / 60).toFixed(1));
}

export interface HoursSummary {
  startDate: string;
  endDate: string;
  target: number;
  booked: number;
  sessions: number;
  remaining: number;
  pct: number;
}

export function getCurrentMonthDates(
  timezone: string = DEFAULT_TIMEZONE,
  referenceDateIso?: string
): { monthDates: string[]; monthStart: string; monthEnd: string; year: number; month: number } {
  const tz = timezone || DEFAULT_TIMEZONE;
  const anchorIso = referenceDateIso || getNowPartsInTimezone(tz).todayIso;
  const [yStr, mStr] = anchorIso.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthDates: string[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    monthDates.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }

  return {
    monthDates,
    monthStart: monthDates[0],
    monthEnd: monthDates[monthDates.length - 1],
    year,
    month,
  };
}

function getDatesInRange(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const cursor = new Date(Date.UTC(sy, (sm || 1) - 1, sd || 1, 12, 0, 0));
  const end = new Date(Date.UTC(ey, (em || 1) - 1, ed || 1, 12, 0, 0));
  const dates: string[] = [];
  while (cursor <= end) {
    dates.push(
      `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function getSessionDurationMinutes(s: {
  duration_minutes?: number | null;
  durationMinutes?: number | null;
  start_time?: string | null;
  end_time?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}): number {
  const explicit = Number(s?.duration_minutes ?? s?.durationMinutes);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const st = s?.start_time ?? s?.startTime;
  const et = s?.end_time ?? s?.endTime;
  if (st && et) {
    const diff = timeToMinutes(String(et).slice(0, 5)) - timeToMinutes(String(st).slice(0, 5));
    if (diff > 0) return diff;
  }
  return 60;
}

export function computeHoursSummary(params: {
  startDate: string;
  endDate: string;
  timezone?: string;
  weeklyRanges: Partial<Record<string, DayAvailability>>;
  overrides: AvailabilityOverride[];
  sessions?: Array<{
    scheduled_date?: string | null;
    date?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    duration_minutes?: number | null;
    durationMinutes?: number | null;
    status?: string | null;
  }>;
}): HoursSummary {
  const {
    startDate,
    endDate,
    timezone = DEFAULT_TIMEZONE,
    weeklyRanges,
    overrides = [],
    sessions = [],
  } = params;
  const dates = getDatesInRange(startDate, endDate);
  const target = computeTargetHoursForDates(dates, timezone, weeklyRanges, overrides);

  const matching = sessions.filter((s) => {
    const d = String(s?.scheduled_date ?? s?.date ?? '').slice(0, 10);
    const status = String(s?.status || '').toLowerCase();
    return d >= startDate && d <= endDate && status !== 'cancelled' && status !== 'declined';
  });

  const bookedMinutes = matching.reduce((acc, s) => acc + getSessionDurationMinutes(s), 0);
  const booked = Number((bookedMinutes / 60).toFixed(1));
  const remaining = Math.max(0, Number((target - booked).toFixed(1)));
  const pct = target > 0 ? Math.min(100, Math.round((booked / target) * 100)) : 0;

  return {
    startDate,
    endDate,
    target,
    booked,
    sessions: matching.length,
    remaining,
    pct,
  };
}

export function computeWeeklyTargetHours(params: {
  timezone?: string;
  weekDates?: string[];
  referenceDateIso?: string;
  weeklyRanges: Partial<Record<string, DayAvailability>>;
  overrides: AvailabilityOverride[];
}): number {
  const { timezone = DEFAULT_TIMEZONE, weekDates, referenceDateIso, weeklyRanges, overrides = [] } = params;
  const dates = weekDates ?? getCurrentWeekDates(timezone, referenceDateIso).weekDates;
  return computeTargetHoursForDates(dates, timezone, weeklyRanges, overrides);
}

export function computeMonthlyTargetHours(params: {
  year: number;
  month: number; // 1-12
  timezone?: string;
  weeklyRanges: Partial<Record<string, DayAvailability>>;
  overrides: AvailabilityOverride[];
}): number {
  const { year, month, timezone = DEFAULT_TIMEZONE, weeklyRanges, overrides = [] } = params;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dates: string[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    dates.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return computeTargetHoursForDates(dates, timezone, weeklyRanges, overrides);
}

export function getOpenSlotsThisWeek(params: {
  timezone?: string;
  weeklyRanges: Partial<Record<string, DayAvailability>>;
  overrides: AvailabilityOverride[];
  durationMin: number;
  bufferMin: number;
  maxPerDay: number;
  bookedSessions: Array<{ scheduled_date: string; start_time: string; end_time: string; status: string }>;
  days?: number;
}): { total: number; byDate: Array<{ dateStr: string; slots: TimeRange[] }> } {
  const {
    timezone = DEFAULT_TIMEZONE,
    weeklyRanges,
    overrides = [],
    durationMin,
    bufferMin,
    maxPerDay,
    bookedSessions,
    days = 7,
  } = params;

  const { todayIso } = getNowPartsInTimezone(timezone);
  const [y, m, d] = todayIso.split('-').map(Number);
  const byDate: Array<{ dateStr: string; slots: TimeRange[] }> = [];
  let total = 0;

  for (let offset = 0; offset < days; offset++) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
    const dateStr = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const slots = generateSlotsForDate({
      dateStr,
      timezone,
      weeklyRanges,
      overrides,
      durationMin,
      bufferMin,
      maxPerDay,
      bookedSessions,
    });
    total += slots.length;
    if (slots.length > 0) byDate.push({ dateStr, slots });
  }

  return { total, byDate };
}
