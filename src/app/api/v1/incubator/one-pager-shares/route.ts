import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function resolveSessionIncubatorId(req: NextRequest, user: any): Promise<string | null> {
  const headerOrg = req.headers.get('x-org-id');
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
  return headerOrg || null;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const rawIds = (req.nextUrl.searchParams.get('startup_ids') || '').trim();
    const requestedIds = rawIds
      ? rawIds
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
          .slice(0, 100)
      : [];

    let startupQuery = supabaseAdmin
      .from('startups')
      .select('id')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null)
      .limit(100);
    if (requestedIds.length > 0) {
      startupQuery = startupQuery.in('id', requestedIds);
    }

    const { data: startups } = await startupQuery;

    const startupIds = (startups || []).map((s: any) => s.id);
    if (startupIds.length === 0) {
      return NextResponse.json(
        { success: true, shares: {}, latestSurveys: {} },
        { headers: { 'Cache-Control': 'no-store, private' } }
      );
    }

    const [{ data: shares }, { data: surveys }] = await Promise.all([
      supabaseAdmin
        .from('one_pager_shares')
        .select('id, startup_id, token, expires_at, revoked, created_at')
        .in('startup_id', startupIds)
        .eq('revoked', false)
        .order('created_at', { ascending: false })
        .limit(500),
      supabaseAdmin
        .from('startup_surveys')
        .select('startup_id, survey_no, revenue, funding_raised, customers, team_size, jobs_created, milestones, submitted_at')
        .in('startup_id', startupIds)
        .eq('status', 'submitted')
        .order('survey_no', { ascending: false })
        .limit(500),
    ]);

    const now = Date.now();
    const sharesMap: Record<string, any> = {};
    for (const sh of shares || []) {
      if (sharesMap[sh.startup_id]) continue;
      if (sh.expires_at && new Date(sh.expires_at).getTime() < now) continue;
      sharesMap[sh.startup_id] = sh;
    }

    const surveysMap: Record<string, any> = {};
    for (const sv of surveys || []) {
      if (!surveysMap[sv.startup_id]) {
        surveysMap[sv.startup_id] = sv;
      }
    }

    return NextResponse.json(
      {
        success: true,
        shares: sharesMap,
        latestSurveys: surveysMap,
      },
      { headers: { 'Cache-Control': 'no-store, private' } }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const startupId = body.startup_id;
    if (!startupId) {
      return NextResponse.json({ error: 'startup_id is required' }, { status: 400 });
    }

    const { data: st } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('id', startupId)
      .eq('organization_id', incubatorId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!st) {
      return NextResponse.json({ error: 'Startup not found in this incubator' }, { status: 404 });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const { data: created, error } = await supabaseAdmin
      .from('one_pager_shares')
      .insert({
        startup_id: startupId,
        token,
        expires_at: expiresAt,
        revoked: false,
      })
      .select('id, startup_id, token, expires_at, revoked, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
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

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const shareId = body.id;
    const startupId = body.startup_id;
    if (!shareId && !startupId) {
      return NextResponse.json({ error: 'Share id or startup_id is required' }, { status: 400 });
    }

    const { data: startups } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null);

    const allowedIds = new Set((startups || []).map((s: any) => s.id));

    let query = supabaseAdmin.from('one_pager_shares').update({ revoked: true });
    if (shareId) {
      const { data: existing } = await supabaseAdmin
        .from('one_pager_shares')
        .select('id, startup_id')
        .eq('id', shareId)
        .maybeSingle();
      if (!existing || !allowedIds.has(existing.startup_id)) {
        return NextResponse.json({ error: 'Share link not found' }, { status: 404 });
      }
      query = query.eq('id', shareId);
    } else {
      if (!allowedIds.has(startupId)) {
        return NextResponse.json({ error: 'Startup not found' }, { status: 404 });
      }
      query = query.eq('startup_id', startupId).eq('revoked', false);
    }

    const { error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
