import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const isUuid = (v?: string | null) =>
  Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v));

async function resolveSessionIncubatorId(req: NextRequest, user: any): Promise<string | null> {
  if (user?.organization_id) return user.organization_id;
  if (isUuid(user?.id)) {
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (org?.id) return org.id;
  }
  if (user?.email) {
    const emailLower = user.email.trim().toLowerCase();
    const { data: uRec } = await supabaseAdmin
      .from('users')
      .select('organization_id')
      .ilike('email', emailLower)
      .maybeSingle();
    if (uRec?.organization_id) return uRec.organization_id;

    const { data: orgByEmail } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .ilike('founder_email', emailLower)
      .maybeSingle();
    if (orgByEmail?.id) return orgByEmail.id;

    const { data: collab } = await supabaseAdmin
      .from('organization_collaborators')
      .select('organization_id')
      .ilike('email', emailLower)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();
    if (collab?.organization_id) return collab.organization_id;
  }
  const role = (user?.role || '').toLowerCase();
  const isStaff =
    role === 'super-admin' ||
    role === 'super_admin' ||
    role === 'admin' ||
    role.includes('incubator') ||
    user?.id === 'mock-user-admin';
  if (isStaff) {
    const reqOrg = req.headers.get('x-org-id') || req.nextUrl.searchParams.get('org_id');
    if (isUuid(reqOrg)) return reqOrg;
  }
  return null;
}

async function verifyStartupAccess(startupId: string, incubatorId: string) {
  const { data: startup } = await supabaseAdmin
    .from('startups')
    .select('id, startup_name, organization_id, founder_id, founder_email')
    .eq('id', startupId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!startup) return null;
  if (startup.organization_id === incubatorId) return startup;

  const { data: coinc } = await supabaseAdmin
    .from('co_incubations')
    .select('id')
    .eq('startup_id', startupId)
    .eq('co_incubator_id', incubatorId)
    .eq('status', 'active')
    .maybeSingle();

  return coinc ? startup : null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: startupId } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const startup = await verifyStartupAccess(startupId, incubatorId);
    if (!startup) {
      return NextResponse.json({ error: 'Forbidden or startup not found' }, { status: 403 });
    }

    const { data, error } = await supabaseAdmin
      .from('startup_surveys')
      .select('*')
      .eq('startup_id', startupId)
      .order('survey_no', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: startupId } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const startup = await verifyStartupAccess(startupId, incubatorId);
    if (!startup) {
      return NextResponse.json({ error: 'Forbidden or startup not found' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { surveyId, is_locked } = body;
    if (!surveyId || typeof is_locked !== 'boolean') {
      return NextResponse.json({ error: 'surveyId and boolean is_locked are required' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('startup_surveys')
      .update({ is_locked })
      .eq('id', surveyId)
      .eq('startup_id', startupId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: startupId } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const incubatorId = await resolveSessionIncubatorId(req, user);
    if (!incubatorId) {
      return NextResponse.json({ error: 'Organization ID not found in session' }, { status: 403 });
    }

    const startup = await verifyStartupAccess(startupId, incubatorId);
    if (!startup) {
      return NextResponse.json({ error: 'Forbidden or startup not found' }, { status: 403 });
    }

    // Ensure there is a pending/due survey or create next survey_no
    const { data: existingSurveys } = await supabaseAdmin
      .from('startup_surveys')
      .select('id, survey_no, status')
      .eq('startup_id', startupId)
      .order('survey_no', { ascending: false });

    const latest = existingSurveys?.[0];
    let targetSurveyNo = latest?.survey_no || 1;
    let createdSurvey: any = null;

    if (!latest || latest.status === 'submitted') {
      targetSurveyNo = (latest?.survey_no || 0) + 1;
      const { data: ins } = await supabaseAdmin
        .from('startup_surveys')
        .insert({
          startup_id: startupId,
          survey_no: targetSurveyNo,
          status: 'pending',
          is_locked: false,
        })
        .select()
        .single();
      createdSurvey = ins;
    }

    // Resolve founder user ID and insert notification for the startup
    let recipientId = startup.founder_id;
    if (!recipientId && startup.founder_email) {
      const { data: uRow } = await supabaseAdmin
        .from('users')
        .select('id')
        .ilike('email', startup.founder_email.trim())
        .maybeSingle();
      recipientId = uRow?.id || null;
    }

    if (recipientId) {
      await supabaseAdmin.from('notifications').insert({
        organization_id: incubatorId,
        recipient_id: recipientId,
        title: `Survey ${targetSurveyNo} Requested`,
        message: `Your incubator has requested an update for Survey ${targetSurveyNo} (${startup.startup_name || 'your startup'}). Please submit it in the Surveys tab.`,
        notification_type: 'survey_request',
        related_entity_type: 'startup',
        related_entity_id: startupId,
      });
    }

    return NextResponse.json({
      success: true,
      survey: createdSurvey,
      survey_no: targetSurveyNo,
      notified: Boolean(recipientId),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
