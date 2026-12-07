import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: 'Link unavailable' }, { status: 404 });
    }

    const { data: share, error: shareErr } = await supabaseAdmin
      .from('one_pager_shares')
      .select('id, startup_id, expires_at, revoked')
      .eq('token', token)
      .maybeSingle();

    if (
      shareErr ||
      !share ||
      share.revoked ||
      (share.expires_at && new Date(share.expires_at).getTime() < Date.now())
    ) {
      return NextResponse.json({ error: 'Link unavailable' }, { status: 404 });
    }

    const [{ data: startup, error: stErr }, { data: latestSurvey }] = await Promise.all([
      supabaseAdmin
        .from('startups')
        .select(
          'id, startup_name, name, logo_url, logo_color, initials, sector, stage, tagline, description, problem_statement, solution_description, target_market, business_model, funding_ask, funding_raised, founder_name, team_size, contact_email, founder_email, website, one_pager_updated_at, updated_at, created_at'
        )
        .eq('id', share.startup_id)
        .is('deleted_at', null)
        .maybeSingle(),
      supabaseAdmin
        .from('startup_surveys')
        .select('survey_no, revenue, funding_raised, customers, team_size, jobs_created, milestones, submitted_at')
        .eq('startup_id', share.startup_id)
        .eq('status', 'submitted')
        .order('survey_no', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (stErr || !startup) {
      return NextResponse.json({ error: 'Link unavailable' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        startup,
        latest_survey: latestSurvey || null,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Link unavailable' }, { status: 500 });
  }
}

