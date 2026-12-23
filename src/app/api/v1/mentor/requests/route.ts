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

    const { data, error } = await supabaseAdmin
      .from('startup_mentors')
      .select('id, startup_id, mentor_id, status, notes, created_at, updated_at, startup:startups(id, startup_name, sector, stage)')
      .eq('mentor_id', mentor.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load requests' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const { request_id, action, reason } = body;
    if (!request_id || !['accept', 'decline'].includes(action)) {
      return NextResponse.json({ error: 'request_id and action (accept|decline) are required.' }, { status: 400 });
    }
    if (action === 'decline' && !String(reason || '').trim()) {
      return NextResponse.json({ error: 'Decline reason is required.' }, { status: 400 });
    }

    const { data: mentor } = await supabaseAdmin
      .from('mentors')
      .select('id')
      .eq('user_id', user!.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!mentor) {
      return NextResponse.json({ error: 'Mentor profile not found' }, { status: 403 });
    }

    const { data: reqRow } = await supabaseAdmin
      .from('startup_mentors')
      .select('id, mentor_id, notes')
      .eq('id', request_id)
      .eq('mentor_id', mentor.id)
      .maybeSingle();

    if (!reqRow) {
      return NextResponse.json({ error: 'Forbidden: request not found for this mentor' }, { status: 403 });
    }

    const newStatus = action === 'accept' ? 'active' : 'declined';
    const updatedNotes =
      action === 'decline'
        ? `${reqRow.notes ? `${reqRow.notes}\n` : ''}Decline reason: ${String(reason).trim()}`
        : reqRow.notes;

    const { data, error } = await supabaseAdmin
      .from('startup_mentors')
      .update({
        status: newStatus,
        notes: updatedNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', request_id)
      .eq('mentor_id', mentor.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update request' }, { status: 500 });
  }
}
