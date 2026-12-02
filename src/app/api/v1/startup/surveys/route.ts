import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { StartupService } from '@/backend/services/startupService';
import { FUNDING_COMPLIANCE_THRESHOLD, getMissingFundingCompliance } from '@/shared/compliance';

export const dynamic = 'force-dynamic';

const isUuid = (v?: string | null) =>
  Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v));

async function resolveSessionStartupId(req: NextRequest, user: any, bodyStartupId?: string): Promise<string | null> {
  if (!user?.id && !user?.email) return null;

  const emailLower = (user.email || '').trim().toLowerCase();
  const selectedCookieId = req.cookies.get('selected_startup_id')?.value;
  const requestedId = req.nextUrl.searchParams.get('startup_id') || bodyStartupId;

  const clauses: string[] = [];
  if (isUuid(user.id)) {
    clauses.push(`founder_id.eq.${user.id}`);
    clauses.push(`created_by.eq.${user.id}`);
  }
  if (emailLower) {
    clauses.push(`founder_email.ilike.${emailLower}`);
    clauses.push(`email.ilike.${emailLower}`);
  }
  const ownerFilter = clauses.join(',');

  if (requestedId && isUuid(requestedId)) {
    if (ownerFilter) {
      const { data: owned } = await supabaseAdmin
        .from('startups')
        .select('id')
        .eq('id', requestedId)
        .or(ownerFilter)
        .is('deleted_at', null)
        .maybeSingle();
      if (owned?.id) return owned.id;
    }
    const role = (user.role || '').toLowerCase();
    const isStaff =
      role === 'super-admin' ||
      role === 'super_admin' ||
      role.includes('admin') ||
      role.includes('incubator') ||
      Boolean(user.organization_id);
    if (isStaff) {
      const { data: orgStartup } = await supabaseAdmin
        .from('startups')
        .select('id, organization_id')
        .eq('id', requestedId)
        .is('deleted_at', null)
        .maybeSingle();
      if (
        orgStartup?.id &&
        (!user.organization_id || !orgStartup.organization_id || orgStartup.organization_id === user.organization_id)
      ) {
        return orgStartup.id;
      }
    }
  }

  if (selectedCookieId && isUuid(selectedCookieId) && ownerFilter) {
    const { data: selected } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('id', selectedCookieId)
      .or(ownerFilter)
      .is('deleted_at', null)
      .maybeSingle();

    if (selected?.id) return selected.id;
  }

  if (ownerFilter) {
    const { data: fallback } = await supabaseAdmin
      .from('startups')
      .select('id')
      .or(ownerFilter)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fallback?.id) return fallback.id;
  }

  const meStartup = await StartupService.getStartup('me', user).catch(() => null);
  return meStartup?.id || null;
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const startupId = await resolveSessionStartupId(req, user);
    if (!startupId) {
      return NextResponse.json({ error: 'Startup not found for authenticated founder' }, { status: 404 });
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

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const body = await req.json().catch(() => ({}));
    const startupId = await resolveSessionStartupId(req, user, body?.startup_id);
    if (!startupId) {
      return NextResponse.json({ error: 'Startup not found for authenticated founder' }, { status: 404 });
    }

    const { data: latest } = await supabaseAdmin
      .from('startup_surveys')
      .select('survey_no')
      .eq('startup_id', startupId)
      .order('survey_no', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextNo = (latest?.survey_no || 0) + 1;
    const status = body.status === 'submitted' ? 'submitted' : 'pending';
    const expectedFunding =
      body.expected_funding === null || body.expected_funding === undefined || body.expected_funding === ''
        ? null
        : Number(body.expected_funding);
    const fundingAmt = Number(expectedFunding ?? body.funding_raised) || 0;

    if (status === 'submitted' && fundingAmt >= FUNDING_COMPLIANCE_THRESHOLD) {
      const { data: st } = await supabaseAdmin
        .from('startups')
        .select('id, organization_id, founder_id, business_plan_url, legally_registered, registration_type, registration_certificate_url')
        .eq('id', startupId)
        .maybeSingle();

      const missing = getMissingFundingCompliance({
        funding_raised: fundingAmt,
        business_plan_url: st?.business_plan_url,
        legally_registered: st?.legally_registered,
        registration_type: st?.registration_type,
        registration_certificate_url: st?.registration_certificate_url,
      });

      if (missing.length > 0) {
        if (st?.founder_id && st?.organization_id) {
          const { data: existingNotif } = await supabaseAdmin
            .from('notifications')
            .select('id')
            .eq('recipient_id', st.founder_id)
            .eq('title', 'Business plan and legal registration required for funding above ₹30 lakh')
            .eq('is_read', false)
            .limit(1)
            .maybeSingle();

          if (!existingNotif) {
            await supabaseAdmin.from('notifications').insert({
              organization_id: st.organization_id,
              recipient_id: st.founder_id,
              title: 'Business plan and legal registration required for funding above ₹30 lakh',
              message: `Missing required compliance items: ${missing.join(', ')}.`,
              notification_type: 'compliance_required',
              related_entity_type: 'startup',
              related_entity_id: st.id,
              is_read: false,
            });
          }
        }
        return NextResponse.json(
          { error: `Business plan and legal registration required for funding above ₹30 lakh. Missing: ${missing.join(', ')}` },
          { status: 400 }
        );
      }
    }

    const { data: created, error } = await supabaseAdmin
      .from('startup_surveys')
      .insert({
        startup_id: startupId,
        survey_no: nextNo,
        status,
        expected_funding: expectedFunding,
        customers: Number(body.customers) || 0,
        team_size: Number(body.team_size) || 0,
        jobs_created: Number(body.jobs_created) || 0,
        milestones: body.milestones || null,
        challenges: body.challenges || null,
        support_needed: body.support_needed || null,
        is_locked: false,
        submitted_at: status === 'submitted' ? new Date().toISOString() : null,
      })
      .select()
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

    const body = await req.json().catch(() => ({}));
    const startupId = await resolveSessionStartupId(req, user, body?.startup_id);
    if (!startupId) {
      return NextResponse.json({ error: 'Startup not found for authenticated founder' }, { status: 404 });
    }
    const id = body.id;
    if (!id) {
      return NextResponse.json({ error: 'Survey ID is required' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('startup_surveys')
      .select('id, is_locked, status, submitted_at')
      .eq('id', id)
      .eq('startup_id', startupId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Survey not found' }, { status: 404 });
    }

    if (existing.is_locked) {
      return NextResponse.json({ error: 'Survey is locked and cannot be edited' }, { status: 403 });
    }

    const nextStatus = body.status === 'submitted' ? 'submitted' : 'pending';
    const expectedFunding =
      body.expected_funding === null || body.expected_funding === undefined || body.expected_funding === ''
        ? null
        : Number(body.expected_funding);
    const fundingAmt = Number(expectedFunding ?? body.funding_raised) || 0;

    if (nextStatus === 'submitted' && fundingAmt >= FUNDING_COMPLIANCE_THRESHOLD) {
      const { data: st } = await supabaseAdmin
        .from('startups')
        .select('id, organization_id, founder_id, business_plan_url, legally_registered, registration_type, registration_certificate_url')
        .eq('id', startupId)
        .maybeSingle();

      const missing = getMissingFundingCompliance({
        funding_raised: fundingAmt,
        business_plan_url: st?.business_plan_url,
        legally_registered: st?.legally_registered,
        registration_type: st?.registration_type,
        registration_certificate_url: st?.registration_certificate_url,
      });

      if (missing.length > 0) {
        if (st?.founder_id && st?.organization_id) {
          const { data: existingNotif } = await supabaseAdmin
            .from('notifications')
            .select('id')
            .eq('recipient_id', st.founder_id)
            .eq('title', 'Business plan and legal registration required for funding above ₹30 lakh')
            .eq('is_read', false)
            .limit(1)
            .maybeSingle();

          if (!existingNotif) {
            await supabaseAdmin.from('notifications').insert({
              organization_id: st.organization_id,
              recipient_id: st.founder_id,
              title: 'Business plan and legal registration required for funding above ₹30 lakh',
              message: `Missing required compliance items: ${missing.join(', ')}.`,
              notification_type: 'compliance_required',
              related_entity_type: 'startup',
              related_entity_id: st.id,
              is_read: false,
            });
          }
        }
        return NextResponse.json(
          { error: `Business plan and legal registration required for funding above ₹30 lakh. Missing: ${missing.join(', ')}` },
          { status: 400 }
        );
      }
    }

    const patch: Record<string, any> = {
      status: nextStatus,
      expected_funding: expectedFunding,
      customers: Number(body.customers) || 0,
      team_size: Number(body.team_size) || 0,
      jobs_created: Number(body.jobs_created) || 0,
      milestones: body.milestones ?? null,
      challenges: body.challenges ?? null,
      support_needed: body.support_needed ?? null,
      submitted_at:
        nextStatus === 'submitted'
          ? existing.submitted_at || new Date().toISOString()
          : existing.submitted_at,
    };

    const { data: updated, error } = await supabaseAdmin
      .from('startup_surveys')
      .update(patch)
      .eq('id', id)
      .eq('startup_id', startupId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
