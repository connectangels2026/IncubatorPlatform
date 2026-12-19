import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const { data: mentor } = await supabaseAdmin
      .from('mentors')
      .select('id, organization_id')
      .eq('user_id', user!.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!mentor) {
      return NextResponse.json({ success: true, data: [] });
    }

    const [{ data, error }, { data: feedbackRows }] = await Promise.all([
      supabaseAdmin
        .from('session_reports')
        .select('*, startups(startup_name), mentorship_sessions(session_title, scheduled_date)')
        .eq('mentor_id', mentor.id)
        .order('updated_at', { ascending: false }),
      supabaseAdmin
        .from('session_feedback')
        .select('session_id, rating, comment, created_at')
        .eq('mentor_id', mentor.id),
    ]);

    if (error) {
      return NextResponse.json({ success: true, data: [] });
    }

    const fbMap = new Map((feedbackRows || []).map((f: any) => [f.session_id, f]));
    const enriched = (data || []).map((r: any) => ({
      ...r,
      founder_feedback: fbMap.get(r.session_id) || null,
    }));

    return NextResponse.json({ success: true, data: enriched });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load reports' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const { session_id, status } = body;
    if (!session_id) {
      return NextResponse.json({ error: 'session_id is required' }, { status: 400 });
    }

    const { data: mentor } = await supabaseAdmin
      .from('mentors')
      .select('id, organization_id')
      .eq('user_id', user!.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!mentor) {
      return NextResponse.json({ error: 'Mentor profile not found' }, { status: 403 });
    }

    const { data: sess } = await supabaseAdmin
      .from('mentorship_sessions')
      .select('id, mentor_id, startup_id, organization_id, status')
      .eq('id', session_id)
      .eq('mentor_id', mentor.id)
      .maybeSingle();

    if (!sess) {
      return NextResponse.json({ error: 'Forbidden: session not found for this mentor' }, { status: 403 });
    }
    if (String(sess.status).toLowerCase() !== 'completed') {
      return NextResponse.json({ error: 'Reports can only be submitted for completed sessions' }, { status: 400 });
    }

    const { data: existing } = await supabaseAdmin
      .from('session_reports')
      .select('id, status, submitted_at')
      .eq('session_id', session_id)
      .maybeSingle();

    if (existing?.status === 'submitted' && existing?.submitted_at) {
      const ageMs = Date.now() - new Date(existing.submitted_at).getTime();
      if (ageMs > 24 * 60 * 60 * 1000) {
        return NextResponse.json({ error: 'Reports can only be edited within 24 hours of submission' }, { status: 403 });
      }
    }

    const nowIso = new Date().toISOString();
    const reportStatus = status === 'submitted' ? 'submitted' : 'draft';
    const payload = {
      session_id,
      mentor_id: mentor.id,
      startup_id: sess.startup_id,
      organization_id: sess.organization_id || mentor.organization_id,
      discussion_topics: String(body.discussion_topics || '').trim(),
      key_challenges: String(body.key_challenges || '').trim(),
      advice_provided: String(body.advice_provided || '').trim(),
      progress_since_last: String(body.progress_since_last || '').trim(),
      action_items: Array.isArray(body.action_items) ? body.action_items : [],
      next_meeting_recommendation: String(body.next_meeting_recommendation || '').trim(),
      progress_status: body.progress_status || null,
      status: reportStatus,
      submitted_at: reportStatus === 'submitted' ? existing?.submitted_at || nowIso : null,
      updated_at: nowIso,
    };

    const { data, error } = await supabaseAdmin
      .from('session_reports')
      .upsert(payload, { onConflict: 'session_id' })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save report' }, { status: 500 });
  }
}
