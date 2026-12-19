import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { StartupService } from '@/backend/services/startupService';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { generateSlotsForDate, getDayShortInTimezone } from '@/shared/mentorAvailability';

export const dynamic = 'force-dynamic';

const DAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function addHour(timeStr: string): string {
  const [hStr, mStr] = timeStr.split(':');
  const h = Math.min(23, (parseInt(hStr, 10) || 9) + 1);
  return `${String(h).padStart(2, '0')}:${(mStr || '00').slice(0, 2)}`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const startup = await StartupService.getStartup(id, user);
    if (!startup) {
      return NextResponse.json({ error: 'Startup not found' }, { status: 404 });
    }

    const daysParam = Math.min(30, Math.max(7, Number(req.nextUrl.searchParams.get('days') || 14)));

    // Fetch only active mentor allocations for this startup
    const { data: allocations, error: allocErr } = await supabaseAdmin
      .from('startup_mentors')
      .select(`
        id,
        mentor_id,
        mentor_type,
        domain,
        status,
        mentor:mentors (
          id,
          user_id,
          is_active,
          is_available,
          availability_hours_per_month,
          preferred_meeting_mode,
          timezone,
          calendar_url,
          availability_json,
          availability_ranges,
          availability_overrides,
          session_duration,
          buffer_minutes,
          max_sessions_per_day,
          company_background,
          user:users (
            id,
            first_name,
            last_name,
            full_name,
            email
          )
        )
      `)
      .eq('startup_id', startup.id)
      .eq('status', 'active');

    if (allocErr) throw allocErr;

    const activeMentors = (allocations || [])
      .map((a: any) => ({ alloc: a, mentor: Array.isArray(a.mentor) ? a.mentor[0] : a.mentor }))
      .filter(({ mentor }) => {
        if (!mentor || !mentor.is_active || !mentor.is_available) return false;
        const mStatus = (mentor.status || 'active').toLowerCase();
        return mStatus === 'active';
      });

    if (activeMentors.length === 0) {
      return NextResponse.json({ success: true, mentors: [] });
    }

    const mentorIds = activeMentors.map(({ mentor }) => mentor.id);
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const startOfMonthStr = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];

    const { data: existingSessions } = await supabaseAdmin
      .from('mentorship_sessions')
      .select('id, mentor_id, scheduled_date, start_time, end_time, status')
      .in('mentor_id', mentorIds)
      .gte('scheduled_date', startOfMonthStr)
      .in('status', ['requested', 'scheduled', 'completed']);

    const sessionsList = existingSessions || [];

    const result = activeMentors.map(({ alloc, mentor }) => {
      const mUser = Array.isArray(mentor.user) ? mentor.user[0] : mentor.user;
      const mentorName =
        mUser?.full_name ||
        [mUser?.first_name, mUser?.last_name].filter(Boolean).join(' ').trim() ||
        mUser?.email?.split('@')[0] ||
        'Mentor';

      const availJson = mentor.availability_json || {};
      const weeklyGrid: Record<string, string[]> = availJson.weekly_grid || {};
      const weeklyRanges =
        mentor.availability_ranges && Object.keys(mentor.availability_ranges).length > 0
          ? mentor.availability_ranges
          : availJson.availability_ranges && Object.keys(availJson.availability_ranges).length > 0
          ? availJson.availability_ranges
          : Object.fromEntries(
              Object.entries(weeklyGrid).map(([day, list]) => [
                day,
                {
                  enabled: Array.isArray(list) && list.length > 0,
                  ranges: (Array.isArray(list) ? list : []).map((t: string) =>
                    t.includes('-')
                      ? { start: t.split('-')[0].trim().slice(0, 5), end: t.split('-')[1].trim().slice(0, 5) }
                      : { start: t.slice(0, 5), end: addHour(t) }
                  ),
                },
              ])
            );

      const overrides = Array.isArray(mentor.availability_overrides)
        ? mentor.availability_overrides
        : Array.isArray(availJson.availability_overrides)
        ? availJson.availability_overrides
        : [];
      const durationMin = Number(mentor.session_duration || availJson.session_duration || 45);
      const bufferMin = Number(mentor.buffer_minutes ?? availJson.buffer_minutes ?? 15);
      const maxPerDay = Number(mentor.max_sessions_per_day || availJson.max_sessions_per_day || 4);
      const mentorTz = mentor.timezone || 'Asia/Kolkata';
      const vacationDate: string = availJson.vacation_date || '';
      const monthlyCap = Number(mentor.availability_hours_per_month || 10);

      const mentorSessions = sessionsList.filter((s: any) => s.mentor_id === mentor.id);
      const monthCount = mentorSessions.filter((s: any) => s.scheduled_date >= startOfMonthStr).length;
      const remainingCap = Math.max(0, monthlyCap - monthCount);

      const openSlots: Array<{
        date: string;
        day: string;
        start_time: string;
        end_time: string;
        label: string;
      }> = [];

      if (remainingCap > 0) {
        for (let offset = 0; offset < daysParam; offset++) {
          const d = new Date(today.getTime() + offset * 86400000);
          const dateStr = d.toLocaleDateString('en-CA', { timeZone: mentorTz });
          if (dateStr < todayStr) continue;
          if (vacationDate && dateStr <= vacationDate) continue;

          const dayShort = getDayShortInTimezone(dateStr, mentorTz);
          const daySlots = generateSlotsForDate({
            dateStr,
            timezone: mentorTz,
            weeklyRanges,
            overrides,
            durationMin,
            bufferMin,
            maxPerDay,
            bookedSessions: mentorSessions,
          });

          for (const sl of daySlots) {
            openSlots.push({
              date: dateStr,
              day: dayShort,
              start_time: sl.start,
              end_time: sl.end,
              label: `${dayShort}, ${dateStr} · ${sl.start}–${sl.end} (${mentorTz})`,
            });
          }
        }
      }

      return {
        mentor_id: mentor.id,
        allocation_id: alloc.id,
        name: mentorName,
        domain: alloc.domain || 'Advisory',
        mentor_type: alloc.mentor_type || 'General',
        company: mentor.company_background || '',
        timezone: mentor.timezone || 'Asia/Kolkata',
        preferred_meeting_mode: mentor.preferred_meeting_mode || 'video',
        monthly_cap: monthlyCap,
        booked_this_month: monthCount,
        remaining_slots_this_month: remainingCap,
        open_slots: openSlots,
      };
    });

    return NextResponse.json({ success: true, mentors: result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

