import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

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
    const notes: string = String(body.notes || '').trim();

    if (startupIds.length === 0 || !mentorId) {
      return NextResponse.json(
        { error: 'startup_ids (non-empty array) and mentor_id are required.' },
        { status: 400 }
      );
    }

    // 1. Verify mentor belongs to org and check capacity
    const { data: mentor, error: mentorErr } = await supabaseAdmin
      .from('mentors')
      .select('id, organization_id, is_active, is_available, max_startups')
      .eq('id', mentorId)
      .eq('organization_id', orgId!)
      .is('deleted_at', null)
      .maybeSingle();

    if (mentorErr || !mentor) {
      return NextResponse.json({ error: 'Mentor not found in your organization.' }, { status: 404 });
    }

    const capacity = Number(mentor.max_startups || 5);

    const [{ data: existingAllocs }, { data: validStartups }] = await Promise.all([
      supabaseAdmin
        .from('startup_mentors')
        .select('startup_id, status')
        .eq('mentor_id', mentorId)
        .eq('organization_id', orgId!)
        .in('status', ['pending', 'active']),
      supabaseAdmin
        .from('startups')
        .select('id, startup_name')
        .eq('organization_id', orgId!)
        .in('id', startupIds)
        .is('deleted_at', null),
    ]);

    const currentCount = (existingAllocs || []).length;
    const alreadyAllocatedSet = new Set((existingAllocs || []).map((a: any) => a.startup_id));
    const validStartupMap = new Map((validStartups || []).map((s: any) => [s.id, s.startup_name]));

    const toInsert: any[] = [];
    const skipped: { startup_id: string; startup_name: string; reason: string }[] = [];
    const failed: { startup_id: string; reason: string }[] = [];

    for (const sid of startupIds) {
      const sName = validStartupMap.get(sid);
      if (!sName) {
        failed.push({ startup_id: sid, reason: 'Startup not found in your organization' });
        continue;
      }
      if (alreadyAllocatedSet.has(sid)) {
        skipped.push({ startup_id: sid, startup_name: sName, reason: 'Already pending or active with this mentor' });
        continue;
      }
      toInsert.push({
        organization_id: orgId!,
        startup_id: sid,
        mentor_id: mentorId,
        status: 'pending',
        notes: notes || null,
        allocated_by: user?.id || null,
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
        return NextResponse.json({ error: insertErr.message }, { status: 500 });
      }
      sent = inserted || [];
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
