import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { StartupService } from '@/modules/startups/services';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { checkOrgQuota } from '@/backend/lib/pricingApi';

async function sendFounderTempPasswordEmail(params: {
  to: string;
  founderName: string;
  startupName: string;
  tempPassword: string;
  loginUrl: string;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { sent: false, error: 'RESEND_API_KEY is not configured' };
  }
  const fromEmail = (process.env.RESEND_FROM_EMAIL || 'Arba360 <onboarding@resend.dev>').trim();
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject: `Your founder login for ${params.startupName} on Arba360`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
            <h2 style="margin: 0 0 12px;">Welcome to ${params.startupName}</h2>
            <p style="font-size: 14px; line-height: 1.6; color: #334155;">
              Hi ${params.founderName || 'Founder'},<br/><br/>
              Your incubator has onboarded <strong>${params.startupName}</strong> on Arba360. Use the credentials below to sign in:
            </p>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 13px;">
              <div><strong>Email:</strong> ${params.to}</div>
              <div style="margin-top: 6px;"><strong>Temporary Password:</strong> <code>${params.tempPassword}</code></div>
            </div>
            <p style="font-size: 13px; color: #b45309; font-weight: 600;">
              You must change your password on first login.
            </p>
            <p style="margin: 20px 0;">
              <a href="${params.loginUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600; font-size: 14px;">
                Log in to Arba360
              </a>
            </p>
          </div>
        `,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      return { sent: false, error: errData?.message || `Resend HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Resend request failed' };
  }
}

export async function GET(req: NextRequest) {
  try {
    const { errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { orgId, errorResponse: tenantError } = requireOrg(req);
    if (tenantError) return tenantError;

    const url = req.nextUrl;
    const checkName = (url.searchParams.get('check_name') || '').trim();
    if (checkName) {
      const { data: dupRow } = await supabaseAdmin
        .from('startups')
        .select('id')
        .eq('organization_id', orgId!)
        .ilike('startup_name', checkName)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      return NextResponse.json({ success: true, exists: Boolean(dupRow) });
    }

    const page = parseInt(url.searchParams.get('page') || '1', 10) || 1;
    const limit = parseInt(url.searchParams.get('limit') || '5', 10) || 5;
    const offset = url.searchParams.get('offset')
      ? parseInt(url.searchParams.get('offset')!, 10)
      : (page - 1) * limit;

    const filter = {
      sector: url.searchParams.get('sector') || undefined,
      stage: url.searchParams.get('stage') || undefined,
      status: url.searchParams.get('status') || undefined,
      search: url.searchParams.get('search') || undefined,
      sort: (url.searchParams.get('sort') as any) || 'created_at',
      order: (url.searchParams.get('order') as any) || 'desc',
      limit,
      offset,
      dashboard: url.searchParams.get('dashboard') || undefined,
      merch: url.searchParams.get('merch') || undefined,
      entity_type: url.searchParams.get('entity_type') || undefined,
      compliance: url.searchParams.get('compliance') || undefined,
      quarter: url.searchParams.get('quarter') || undefined,
      year: url.searchParams.get('year') || undefined,
    };

    const result = await StartupService.getStartups(orgId!, filter);
    return NextResponse.json({
      success: true,
      organization_id: orgId,
      total: result.total,
      overall_total: result.overall_total ?? result.total,
      status_counts: result.status_counts ?? {},
      dashboards_assigned: result.dashboards_assigned ?? 0,
      page,
      limit,
      data: result.startups,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const role = user?.role?.toLowerCase() || '';
    const isAllowed =
      !role ||
      role.includes('admin') ||
      role.includes('incubator') ||
      role === 'founder' ||
      role === 'startup' ||
      Boolean(user?.organization_id);

    if (!isAllowed) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient permissions to create startups' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const queryOrg = req.nextUrl.searchParams.get('org_id') || req.nextUrl.searchParams.get('org');
    const headerOrg = req.headers.get('x-org-id');
    const orgId = headerOrg || queryOrg || body.organization_id || user?.organization_id;

    if (!orgId) {
      return NextResponse.json(
        { error: 'Tenant Isolation Error: Missing organization identifier (x-org-id)' },
        { status: 400 }
      );
    }

    const resolvedName = (body.startup_name || body.name || '').trim();
    const founderName = (body.founder_name || body.founder || '').trim();
    if (!resolvedName || !founderName) {
      return NextResponse.json({ error: 'Validation Error: startup_name and founder_name are required' }, { status: 400 });
    }

    const founderEmail = (body.founder_email || body.email || '').trim().toLowerCase();
    if (!founderEmail) {
      return NextResponse.json({ error: 'Validation Error: founder_email is required' }, { status: 400 });
    }

    const startupType = String(body.startup_type || body.track || '').trim().toLowerCase();
    if (!['pre-incubator', 'incubator'].includes(startupType)) {
      return NextResponse.json(
        { error: 'Validation Error: startup_type (pre-incubator or incubator) is required' },
        { status: 400 }
      );
    }

    const productType = String(body.product_type || '').trim().toLowerCase();
    if (!['software', 'hardware', 'both'].includes(productType)) {
      return NextResponse.json(
        { error: 'Validation Error: product_type (software, hardware, or both) is required' },
        { status: 400 }
      );
    }

    // 0. If a startup ID is provided, update it; otherwise run dup-name + user lookup in parallel
    const targetStartupId = body.id || body.startup_id;
    let existingStartupRecord: any = null;
    if (targetStartupId) {
      const { data: byId } = await supabaseAdmin
        .from('startups')
        .select('*')
        .eq('id', targetStartupId)
        .maybeSingle();
      if (byId) existingStartupRecord = byId;
    }

    let publicUser: { id: string; email: string; role: string | null } | null = null;
    if (!existingStartupRecord) {
      const quota = await checkOrgQuota(orgId, 'startups');
      if (!quota.allowed && quota.errorResponse) {
        return quota.errorResponse;
      }
      const [dupRes, userRes] = await Promise.all([
        supabaseAdmin
          .from('startups')
          .select('id')
          .eq('organization_id', orgId)
          .ilike('startup_name', resolvedName)
          .is('deleted_at', null)
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from('users')
          .select('id, email, role')
          .ilike('email', founderEmail)
          .limit(1)
          .maybeSingle(),
      ]);

      if (dupRes.data) {
        return NextResponse.json(
          { error: 'Startup already exists, choose a different name' },
          { status: 409 }
        );
      }
      publicUser = (userRes.data as any) || null;
    }

    if (existingStartupRecord) {
      const updated = await StartupService.updateStartup(existingStartupRecord.id, orgId, {
        name: resolvedName,
        startup_name: resolvedName,
        founder_name: founderName,
        founder_email: founderEmail,
        email: founderEmail,
        organization_id: orgId,
        stage: body.stage || existingStartupRecord.stage || 'Idea',
        status: (body.status || existingStartupRecord.status || 'pending').toLowerCase(),
        sector: body.sector || body.industry || existingStartupRecord.sector || null,
        industry: body.sector || body.industry || existingStartupRecord.sector || null,
        description: body.description || existingStartupRecord.description || null,
        founder_phone: body.founder_phone || body.contact || existingStartupRecord.founder_phone || null,
      } as any);

      return NextResponse.json({
        success: true,
        data: updated || existingStartupRecord,
        is_updated: true,
      }, { status: 200 });
    }

    // 1. Resolve existing user from parallel public.users lookup (avoid slow auth.admin.listUsers on hot path)
    let founderId: string | null = publicUser?.id || null;
    let existingRole = String(publicUser?.role || '').toLowerCase();
    let tempPasswordForEmail: string | null = null;
    let createdAuthUserId: string | null = null;
    let userAlreadyExisted = Boolean(founderId);

    if (!founderId) {
      // 2. User doesn't exist: create founder in Supabase Auth via Admin API
      const cleanStartup = resolvedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'startup';
      const generatedPassword = `${cleanStartup}@${crypto.randomInt(1000, 10000)}`;

      const adminCreateResult = await supabaseAdmin.auth.admin.createUser({
        email: founderEmail,
        password: generatedPassword,
        email_confirm: true,
        user_metadata: {
          full_name: founderName,
          name: founderName,
          role: 'founder',
          startup_type: startupType,
          product_type: productType,
          first_login_done: false,
        },
      });

      if (adminCreateResult.error) {
        const errMsg = (adminCreateResult.error.message || '').toLowerCase();
        if (
          errMsg.includes('already') ||
          errMsg.includes('exists') ||
          errMsg.includes('duplicate') ||
          (adminCreateResult.error as any).status === 422
        ) {
          // Rare fallback: auth user exists without matching public.users row
          const { data: retryList } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const found = retryList?.users?.find(
            (u) => (u.email || '').trim().toLowerCase() === founderEmail
          );
          if (found) {
            founderId = found.id;
            userAlreadyExisted = true;
            existingRole = String(found.user_metadata?.role || '').toLowerCase();
          }
        }

        if (!founderId) {
          return NextResponse.json(
            { error: adminCreateResult.error.message || 'Failed to create user account' },
            { status: 400 }
          );
        }
      } else {
        founderId = adminCreateResult.data.user.id;
        createdAuthUserId = founderId;
        tempPasswordForEmail = generatedPassword;
      }
    }

    // 3. Guard existing user role, or create profile for new user only
    if (userAlreadyExisted && existingRole && !['founder', 'startup'].includes(existingRole)) {
      return NextResponse.json(
        { error: `Email already belongs to a ${existingRole} account. Use a different email.` },
        { status: 409 }
      );
    }

    if (createdAuthUserId && founderId) {
      const nameArray = founderName.split(' ');
      const firstName = nameArray[0] || 'Founder';
      const lastName = nameArray.slice(1).join(' ') || '';

      const { error: upsertErr } = await supabaseAdmin
        .from('users')
        .upsert({
          id: founderId,
          organization_id: orgId,
          email: founderEmail,
          first_name: firstName,
          last_name: lastName,
          full_name: founderName,
          is_active: true,
          email_verified: true,
          role: 'founder',
          first_login_done: false,
        });
      if (upsertErr && (upsertErr as any).code === '42703') {
        await supabaseAdmin.from('users').upsert({
          id: founderId,
          organization_id: orgId,
          email: founderEmail,
          first_name: firstName,
          last_name: lastName,
          full_name: founderName,
          is_active: true,
          email_verified: true,
          role: 'founder',
        });
      }
    }

    // 4. Create startup in startups table (roll back newly created auth user if insert fails)
    let created: any;
    try {
      created = await StartupService.createStartup({
        ...body,
        startup_name: resolvedName,
        name: resolvedName,
        founder_name: founderName,
        founder_email: founderEmail,
        email: founderEmail,
        founder_id: founderId,
        organization_id: orgId,
        stage: body.stage || 'Idea',
        status: (body.status || 'pending').toLowerCase(),
        is_active: body.status ? body.status.toLowerCase() === 'active' : false,
        track: startupType,
        product_type: productType,
        sector: body.sector || body.industry || null,
        industry: body.sector || body.industry || null,
        description: body.description || null,
        founder_phone: body.founder_phone || body.contact || null,
      });
    } catch (startupCreateErr) {
      if (createdAuthUserId) {
        await supabaseAdmin.from('users').delete().eq('id', createdAuthUserId);
        await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
      }
      throw startupCreateErr;
    }

    // 5. Send Resend email with temp password when a new founder auth user was created
    let emailSent = false;
    let emailError: string | undefined;
    if (tempPasswordForEmail) {
      const origin =
        process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') ||
        `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('x-forwarded-host') || req.headers.get('host') || 'localhost:3000'}`;
      const mailRes = await sendFounderTempPasswordEmail({
        to: founderEmail,
        founderName,
        startupName: resolvedName,
        tempPassword: tempPasswordForEmail,
        loginUrl: `${origin}/login`,
      });
      emailSent = mailRes.sent;
      emailError = mailRes.error;
    }

    return NextResponse.json(
      {
        success: true,
        data: created,
        user_existed: userAlreadyExisted,
        email_sent: emailSent,
        ...(emailError ? { email_error: emailError } : {}),
        ...(tempPasswordForEmail
          ? {
              credentials: {
                email: founderEmail,
                password: tempPasswordForEmail,
              },
            }
          : {}),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
