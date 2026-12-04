import { NextRequest, NextResponse } from 'next/server';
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

    const { data: orgStartups, error: stErr } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('organization_id', incubatorId)
      .is('deleted_at', null);

    if (stErr) {
      return NextResponse.json({ error: stErr.message }, { status: 500 });
    }

    const startupIds = (orgStartups || []).map((s: any) => s.id);
    if (startupIds.length === 0) {
      return NextResponse.json({ success: true, latestByStartup: {} });
    }

    const { data: surveys, error: svErr } = await supabaseAdmin
      .from('startup_surveys')
      .select('id, startup_id, survey_no, status, revenue, funding_raised, customers, team_size, jobs_created, submitted_at')
      .in('startup_id', startupIds)
      .eq('status', 'submitted')
      .order('survey_no', { ascending: false });

    if (svErr) {
      return NextResponse.json({ error: svErr.message }, { status: 500 });
    }

    const latestByStartup: Record<string, any> = {};
    for (const row of surveys || []) {
      if (!latestByStartup[row.startup_id]) {
        latestByStartup[row.startup_id] = row;
      }
    }

    return NextResponse.json({ success: true, latestByStartup });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
