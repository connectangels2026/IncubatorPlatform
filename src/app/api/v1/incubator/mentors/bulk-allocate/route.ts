import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { NotificationService } from '@/backend/services/notificationService';

export const dynamic = 'force-dynamic';

const isValidUUID = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;
    const { orgId, errorResponse: tenantError } = requireOrg(req);
    if (tenantError) return tenantError;

    const body = await req.json();
    const startupIds: string[] = Array.isArray(body.startup_ids)
      ? Array.from(new Set(body.startup_ids.filter(Boolean)))
      : [];
    const mentorId: string = body.mentor_id;
    const mentorType: string = body.mentor_type || 'General';
    const domain: string = String(body.domain || '').trim();
    const notes: string = String(body.notes || '').trim();

    if (startupIds.length === 0 || !mentorId) {
      return NextResponse.json(
        { error: 'startup_ids (non-empty array) and mentor_id are required.' },
        { status: 400 }
      );
    }
    if (!isValidUUID(mentorId)) {
      return NextResponse.json({ error: 'Invalid mentor_id.' }, { status: 400 });
    }

    // 1. Verify mentor exists and check capacity
    const { data: mentor, error: mentorErr } = await supabaseAdmin
      .from('mentors')
      .select(`
        id,
        organization_id,
        is_active,
        is_available,
        primary_expertise,
        expertise_areas,
        user:users (
          id,
          full_name,
          first_name,
          last_name,
          email
        )
      `)
      .eq('id', mentorId)
      .is('deleted_at', null)
      .maybeSingle();

    if (mentorErr) {
      return NextResponse.json({ error: mentorErr.message }, { status: 500 });
    }
    if (!mentor) {
      return NextResponse.json({ error: 'Mentor not found.' }, { status: 404 });
    }

    const capacity = Number((mentor as any).max_startups || 5);
    const domainVal =
      domain ||
      mentor.primary_expertise ||
      (Array.isArray(mentor.expertise_areas) && mentor.expertise_areas[0]) ||
      'Advisory';

    let validAllocatedBy: string | null = null;
    if (user?.id && isValidUUID(user.id)) {
      const { data: uCheck } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('id', user.id)
        .maybeSingle();
      if (uCheck?.id) validAllocatedBy = uCheck.id;
    }

    const [{ data: existingAllocs }, { data: validStartups, error: stErr }] = await Promise.all([
      supabaseAdmin
        .from('startup_mentors')
        .select('startup_id, status')
        .eq('mentor_id', mentorId)
        .in('status', ['pending', 'active']),
      supabaseAdmin
        .from('startups')
        .select('id, startup_name, organization_id')
        .eq('organization_id', orgId!)
        .in('id', startupIds)
        .is('deleted_at', null),
    ]);

    if (stErr) {
      return NextResponse.json({ error: stErr.message }, { status: 500 });
    }

    const currentCount = (existingAllocs || []).length;
    const alreadyAllocatedSet = new Set((existingAllocs || []).map((a: any) => a.startup_id));
    const validStartupMap = new Map(
      (validStartups || []).map((s: any) => [s.id, s])
    );

    const toInsert: any[] = [];
    const sentNames: string[] = [];
    const skipped: { startup_id: string; startup_name: string; reason: string }[] = [];
    const failed: { startup_id: string; reason: string }[] = [];

    for (const sid of startupIds) {
      const st = validStartupMap.get(sid);
      if (!st) {
        failed.push({ startup_id: sid, reason: 'Startup not found in your organization' });
        continue;
      }
      const sName = st.startup_name || 'Startup';
      if (alreadyAllocatedSet.has(sid)) {
        skipped.push({
          startup_id: sid,
          startup_name: sName,
          reason: 'Already pending or active with this mentor',
        });
        continue;
      }
      sentNames.push(sName);
      toInsert.push({
        organization_id: st.organization_id || orgId!,
        startup_id: sid,
        mentor_id: mentorId,
        mentor_type: mentorType,
        domain: domainVal,
        status: 'pending',
        notes: notes || null,
        allocated_by: validAllocatedBy,
      });
    }

    if (currentCount + toInsert.length > capacity) {
      return NextResponse.json(
        {
          error: `Exceeds mentor capacity (${currentCount}/${capacity} used, trying to add ${toInsert.length}).`,
          currentCount,
          capacity,
          requestedCount: toInsert.length,
        },
        { status: 400 }
      );
    }

    let sent: any[] = [];
    if (toInsert.length > 0) {
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('startup_mentors')
        .insert(toInsert)
        .select();

      if (insertErr) {
        console.error('[bulk-allocate] insertErr:', insertErr);
        // Retry with minimal core columns if an optional column/constraint caused the 500
        const minimalRows = toInsert.map((r) => ({
          organization_id: r.organization_id,
          startup_id: r.startup_id,
          mentor_id: r.mentor_id,
          status: 'pending',
          notes: r.notes,
        }));
        const { data: retryInserted, error: retryErr } = await supabaseAdmin
          .from('startup_mentors')
          .insert(minimalRows)
          .select();
        if (retryErr) {
          console.error('[bulk-allocate] retryErr:', retryErr);
          return NextResponse.json(
            { error: retryErr.message || insertErr.message, code: retryErr.code || insertErr.code },
            { status: 500 }
          );
        }
        sent = retryInserted || [];
      } else {
        sent = inserted || [];
      }

      // Grouped notification to mentor
      const u = Array.isArray(mentor.user) ? mentor.user[0] : mentor.user;
      if (u?.id && isValidUUID(u.id)) {
        const mentorName =
          u.full_name ||
          [u.first_name, u.last_name].filter(Boolean).join(' ').trim() ||
          'Mentor';
        try {
          await NotificationService.createNotification({
            organization_id: orgId!,
            recipient_id: u.id,
            recipient_name: mentorName,
            type: 'mentor_allocation_request',
            title:
              sent.length === 1
                ? `New startup request: ${sentNames[0]}`
                : `${sent.length} new startup requests`,
            message: `Requested startups: ${sentNames.join(', ')}${notes ? `. Notes: ${notes}` : ''}`,
            link: '/mentor/requests',
          } as any);
        } catch {}
      }
    }

    return NextResponse.json({
      success: true,
      sent_count: sent.length,
      skipped_count: skipped.length,
      failed_count: failed.length,
      sent,
      skipped,
      failed,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Bulk allocation failed' }, { status: 500 });
  }
}
