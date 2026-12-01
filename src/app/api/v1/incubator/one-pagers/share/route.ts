import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function resolveSessionIncubatorId(user: any): Promise<string | null> {
  if (user?.organization_id) return user.organization_id;
  if (user?.id) {
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (org?.id) return org.id;
  }
  if (user?.email) {
    const { data: uRec } = await supabaseAdmin
      .from('users')
      .select('organization_id')
      .ilike('email', user.email)
      .maybeSingle();
    if (uRec?.organization_id) return uRec.organization_id;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const { data: startups } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null);

    const startupIds = (startups || []).map((s: any) => s.id);
    if (startupIds.length === 0) {
      return NextResponse.json({ success: true, shares: {}, surveys: {} });
    }

    const nowIso = new Date().toISOString();
    const [{ data: shares }, { data: surveys }] = await Promise.all([
      supabaseAdmin
        .from('one_pager_shares')
        .select('id, startup_id, token, expires_at, revoked, created_at')
        .in('startup_id', startupIds)
        .eq('revoked', false)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('startup_surveys')
        .select('startup_id, revenue, funding_raised, customers, team_size, jobs_created, milestones, submitted_at, survey_no')
        .in('startup_id', startupIds)
        .eq('status', 'submitted')
        .order('survey_no', { ascending: false }),
    ]);

    const shareMap: Record<string, any> = {};
    for (const sh of shares || []) {
      if (!shareMap[sh.startup_id]) shareMap[sh.startup_id] = sh;
    }

    const surveyMap: Record<string, any> = {};
    for (const sv of surveys || []) {
      if (!surveyMap[sv.startup_id]) surveyMap[sv.startup_id] = sv;
    }

    return NextResponse.json({ success: true, shares: shareMap, surveys: surveyMap });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const startupId = body.startup_id;
    if (!startupId) {
      return NextResponse.json({ error: 'startup_id is required' }, { status: 400 });
    }

    const { data: startup } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('id', startupId)
      .eq('organization_id', incubatorId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!startup) {
      return NextResponse.json({ error: 'Startup not found in your incubator' }, { status: 404 });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const { data: created, error: insErr } = await supabaseAdmin
      .from('one_pager_shares')
      .insert({
        startup_id: startupId,
        token,
        expires_at: expiresAt,
        revoked: false,
      })
      .select('id, startup_id, token, expires_at, revoked, created_at')
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { share_id, startup_id } = body;
    if (!share_id && !startup_id) {
      return NextResponse.json({ error: 'share_id or startup_id is required' }, { status: 400 });
    }

    const { data: startups } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null);

    const allowedIds = (startups || []).map((s: any) => s.id);
    if (allowedIds.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let query = supabaseAdmin
      .from('one_pager_shares')
      .update({ revoked: true })
      .in('startup_id', allowedIds);

    if (share_id) query = query.eq('id', share_id);
    if (startup_id) query = query.eq('startup_id', startup_id);

    const { error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
