import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

function resolveSiteUrl(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  }
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const forwardedProto = req.headers.get('x-forwarded-proto') || (forwardedHost?.includes('localhost') ? 'http' : 'https');
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, '');
  }
  return (req.nextUrl.origin || 'http://localhost:3000').replace(/\/+$/, '');
}

async function sendViaResendFallback(params: {
  to: string;
  startupName: string;
  founderName?: string | null;
  actionLink: string;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    console.error('[invite-founder] Resend error: RESEND_API_KEY env var is missing');
    return { sent: false, error: 'Resend API key (RESEND_API_KEY) is not configured on the server' };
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
        subject: `Set your password for ${params.startupName} on Arba360`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
            <h2 style="margin: 0 0 12px;">Welcome to ${params.startupName}</h2>
            <p style="font-size: 14px; line-height: 1.6; color: #334155;">
              Hi ${params.founderName || 'Founder'},<br/><br/>
              Your incubator has invited you to activate your founder account for <strong>${params.startupName}</strong>.
              Click the button below to set your password and sign in:
            </p>
            <p style="margin: 24px 0;">
              <a href="${params.actionLink}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600; font-size: 14px;">
                Set Your Password
              </a>
            </p>
            <p style="font-size: 12px; color: #64748b;">
              If the button does not work, copy and paste this link into your browser:<br/>
              <a href="${params.actionLink}" style="color: #2563eb; word-break: break-all;">${params.actionLink}</a>
            </p>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      const detail = errData?.message || errData?.name || `Resend HTTP ${res.status}`;
      console.error('[invite-founder] Resend API error:', {
        status: res.status,
        from: fromEmail,
        to: params.to,
        error: errData || detail,
      });
      return { sent: false, error: `Resend error (from ${fromEmail}): ${detail}` };
    }
    return { sent: true };
  } catch (err: any) {
    console.error('[invite-founder] Resend request failed:', err);
    return { sent: false, error: err?.message || 'Resend request failed' };
  }
}

async function markStartupInvited(startupId: string): Promise<string> {
  const invitedAt = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from('startups')
    .update({ invited_at: invitedAt, invite_status: 'invited' })
    .eq('id', startupId);
  if (error) {
    console.warn('[invite-founder] Could not persist invited_at/invite_status:', error.message);
  }
  return invitedAt;
}

async function ensurePublicUserRecord(params: {
  userId: string;
  email: string;
  name?: string | null;
  organizationId?: string | null;
}) {
  try {
    const fullName = (params.name || params.email.split('@')[0] || 'Founder').trim();
    const parts = fullName.split(/\s+/);
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id, role')
      .or(`id.eq.${params.userId},email.ilike.${params.email}`)
      .limit(1)
      .maybeSingle();

    if (!existing) {
      await supabaseAdmin.from('users').insert({
        id: params.userId,
        email: params.email,
        full_name: fullName,
        first_name: parts[0] || fullName,
        last_name: parts.slice(1).join(' ') || '',
        role: 'startup',
        organization_id: params.organizationId || null,
        email_verified: true,
        is_active: true,
      });
    }
  } catch {
    // Non-blocking profile sync
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: startupId } = await params;

    // 1. Auth check
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    // 2. Incubator staff / admin authorization
    const role = (user?.role || '').toLowerCase();
    const isSuperAdmin = role === 'super-admin' || role === 'super_admin';
    const isStaff =
      isSuperAdmin ||
      role.includes('incubator') ||
      role.includes('admin') ||
      role.includes('staff') ||
      Boolean(user?.organization_id);
    if (!isStaff) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // 3. Fetch the startup to get founder email
    const { data: startup, error: startupErr } = await supabaseAdmin
      .from('startups')
      .select('*')
      .eq('id', startupId)
      .maybeSingle();

    if (startupErr) {
      console.error('[invite-founder] Startup lookup error:', startupErr);
      return NextResponse.json(
        { success: false, error: startupErr.message || 'Failed to load startup' },
        { status: 500 }
      );
    }

    if (!startup) {
      return NextResponse.json({ success: false, error: 'Startup not found' }, { status: 404 });
    }

    const headerOrgId = req.headers.get('x-org-id');
    const callerOrgId = user?.organization_id || headerOrgId;
    if (!isSuperAdmin && callerOrgId && startup.organization_id && startup.organization_id !== callerOrgId) {
      return NextResponse.json({ error: 'Forbidden: Startup belongs to another organization' }, { status: 403 });
    }

    const founderEmail = (startup.founder_email || '').trim().toLowerCase();
    if (!founderEmail) {
      return NextResponse.json(
        { error: 'Startup has no founder email on record' },
        { status: 400 }
      );
    }

    const startupName = startup.startup_name || startup.name || 'your startup';
    const siteUrl = resolveSiteUrl(req);
    const redirectTo = `${siteUrl}/auth/reset-password`;

    // 4. Look up auth user by lowercased and trimmed email
    const { data: userList } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existingUser = userList?.users?.find(
      (u) => (u.email || '').trim().toLowerCase() === founderEmail
    );

    // 5. If user already exists in Supabase Auth: send set/reset password email via Supabase (Resend SMTP)
    if (existingUser) {
      await supabaseAdmin
        .from('startups')
        .update({
          founder_id: existingUser.id,
          founder_email: founderEmail,
        })
        .eq('id', startupId);

      // Ensure email is confirmed so Supabase resetPasswordForEmail works cleanly
      if (!existingUser.email_confirmed_at) {
        await supabaseAdmin.auth.admin
          .updateUserById(existingUser.id, { email_confirm: true })
          .catch(() => {});
      }

      await ensurePublicUserRecord({
        userId: existingUser.id,
        email: founderEmail,
        name: startup.founder_name,
        organizationId: startup.organization_id,
      });

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
      const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
      });

      const { error: resetErr } = await anonClient.auth.resetPasswordForEmail(founderEmail, {
        redirectTo,
      });

      if (!resetErr) {
        const invitedAt = await markStartupInvited(startupId);
        return NextResponse.json({
          success: true,
          existing_user: true,
          email: founderEmail,
          emailSent: true,
          email_sent: true,
          invited_at: invitedAt,
          message: `Set password email sent to ${founderEmail}`,
        });
      }

      console.warn('[invite-founder] Supabase resetPasswordForEmail error, generating admin recovery link:', resetErr.message);

      // Fallback: generate admin recovery link (+ Resend REST API)
      const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: founderEmail,
        options: { redirectTo },
      });

      const actionLink = linkData?.properties?.action_link;
      if (!linkErr && actionLink) {
        const resendRes = await sendViaResendFallback({
          to: founderEmail,
          startupName,
          founderName: startup.founder_name,
          actionLink,
        });

        if (resendRes.sent) {
          const invitedAt = await markStartupInvited(startupId);
          return NextResponse.json({
            success: true,
            existing_user: true,
            email: founderEmail,
            emailSent: true,
            email_sent: true,
            invited_at: invitedAt,
            message: `Set password email sent to ${founderEmail}`,
          });
        }

        const realError = resendRes.error || resetErr.message;
        console.error('[invite-founder] Email delivery failed (existing user):', {
          supabaseError: resetErr.message,
          resendError: resendRes.error,
        });
        return NextResponse.json(
          { success: false, error: realError },
          { status: 500 }
        );
      }

      return NextResponse.json(
        { error: 'Failed to send set-password email: ' + (resetErr.message || linkErr?.message || 'Unknown error') },
        { status: 500 }
      );
    }

    // 6. If user doesn't exist yet: send Supabase native invite email (uses Resend SMTP) redirecting to /auth/reset-password
    const { data: inviteData, error: inviteErr } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(founderEmail, {
        redirectTo,
        data: {
          name: startup.founder_name || '',
          full_name: startup.founder_name || '',
          organization_id: startup.organization_id || '',
          role: 'startup',
          startup_id: startupId,
          startup_name: startupName,
        },
      });

    if (inviteErr) {
      // If user already exists (e.g. beyond first 1000 listUsers page), send recovery/set-password email directly
      if (inviteErr.message?.toLowerCase().includes('already') || inviteErr.message?.toLowerCase().includes('registered')) {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
        const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
        });
        const { error: fallbackResetErr } = await anonClient.auth.resetPasswordForEmail(founderEmail, {
          redirectTo,
        });
        if (!fallbackResetErr) {
          const invitedAt = await markStartupInvited(startupId);
          return NextResponse.json({
            success: true,
            existing_user: true,
            email: founderEmail,
            emailSent: true,
            email_sent: true,
            invited_at: invitedAt,
            message: `Set password email sent to ${founderEmail}`,
          });
        }
      }

      // Fallback: generate invite link + optional Resend API fallback
      const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
        type: 'invite',
        email: founderEmail,
        options: {
          redirectTo,
          data: {
            name: startup.founder_name || '',
            full_name: startup.founder_name || '',
            organization_id: startup.organization_id || '',
            role: 'startup',
            startup_id: startupId,
            startup_name: startupName,
          },
        },
      });

      if (!linkErr && linkData?.user?.id) {
        await supabaseAdmin
          .from('startups')
          .update({
            founder_id: linkData.user.id,
            founder_email: founderEmail,
          })
          .eq('id', startupId);

        await ensurePublicUserRecord({
          userId: linkData.user.id,
          email: founderEmail,
          name: startup.founder_name,
          organizationId: startup.organization_id,
        });
      }

      const actionLink = linkData?.properties?.action_link;
      if (actionLink) {
        const resendRes = await sendViaResendFallback({
          to: founderEmail,
          startupName,
          founderName: startup.founder_name,
          actionLink,
        });

        if (resendRes.sent) {
          const invitedAt = await markStartupInvited(startupId);
          return NextResponse.json({
            success: true,
            email: founderEmail,
            emailSent: true,
            email_sent: true,
            invited_at: invitedAt,
            message: `Invitation email sent to ${founderEmail}`,
          });
        }

        const realError = resendRes.error || inviteErr.message;
        console.error('[invite-founder] Email delivery failed (new user):', {
          supabaseError: inviteErr.message,
          resendError: resendRes.error,
        });
        return NextResponse.json(
          { success: false, error: realError },
          { status: 500 }
        );
      }

      console.error('[invite-founder] Supabase inviteUserByEmail error:', inviteErr);
      return NextResponse.json(
        { error: 'Failed to send invite via Supabase: ' + inviteErr.message },
        { status: 500 }
      );
    }

    // Link startup to newly created invited auth user
    if (inviteData?.user?.id) {
      await supabaseAdmin
        .from('startups')
        .update({
          founder_id: inviteData.user.id,
          founder_email: founderEmail,
        })
        .eq('id', startupId);

      await ensurePublicUserRecord({
        userId: inviteData.user.id,
        email: founderEmail,
        name: startup.founder_name,
        organizationId: startup.organization_id,
      });
    }

    const invitedAt = await markStartupInvited(startupId);

    return NextResponse.json({
      success: true,
      email: founderEmail,
      emailSent: true,
      email_sent: true,
      invited_at: invitedAt,
      message: `Set password invitation sent to ${founderEmail}`,
    });
  } catch (err: any) {
    console.error('[invite-founder] unexpected error:', err);
    return NextResponse.json(
      { error: err?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
