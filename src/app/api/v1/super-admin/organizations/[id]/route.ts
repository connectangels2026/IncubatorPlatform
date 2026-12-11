import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function requireSuperAdmin(req: NextRequest) {
  const { user, errorResponse } = await verifyAuth(req);
  if (errorResponse) return { user: null, errorResponse };
  const isSA = await isSuperAdminEmail(user?.email);
  if (!isSA && user?.role !== 'super-admin' && user?.role !== 'super_admin') {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: 'Forbidden: Super Admin access required' },
        { status: 403 }
      ),
    };
  }
  return { user, errorResponse: null };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { id } = await params;

    const [{ data: org, error }, { data: baseOrg }, { data: activityLogs }, { data: pricingTiers }] =
      await Promise.all([
        supabaseAdmin
          .from('super_admin_organizations_view')
          .select('*')
          .eq('id', id)
          .maybeSingle(),
        supabaseAdmin
          .from('organizations')
          .select('id, name, status, is_active, subscription_status, subscription_tier, founder_email, block_reason')
          .eq('id', id)
          .maybeSingle(),
        supabaseAdmin
          .from('organization_activity_log')
          .select('id, action, description, triggered_by, created_at')
          .eq('organization_id', id)
          .order('created_at', { ascending: false })
          .limit(20),
        supabaseAdmin
          .from('pricing_tiers')
          .select('tier_name, display_name, monthly_price, max_startups')
          .eq('is_active', true)
          .order('display_order', { ascending: true }),
      ]);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const resolvedOrg =
      org ||
      (baseOrg
        ? {
            id: baseOrg.id,
            name: baseOrg.name,
            admin_email: baseOrg.founder_email || '',
            tier: baseOrg.subscription_tier || 'Free Tier',
            status:
              baseOrg.status?.toLowerCase() === 'blocked' ||
              baseOrg.subscription_status?.toLowerCase() === 'blocked'
                ? 'Blocked'
                : baseOrg.is_active === false
                  ? 'Suspended'
                  : 'Active',
          }
        : null);

    if (!resolvedOrg) {
      return NextResponse.json({ success: false, error: 'Organization not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        ...resolvedOrg,
        block_reason: baseOrg?.block_reason ?? resolvedOrg.block_reason ?? null,
        activity_logs: activityLogs || [],
        pricing_tiers: pricingTiers || [],
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load organization details' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const body = await req.json();
    const { action } = body || {};
    const nowIso = new Date().toISOString();

    let { data: orgRow } = await supabaseAdmin
      .from('super_admin_organizations_view')
      .select('id, name, status, tier, billing_email, trial_ends_at')
      .eq('id', id)
      .maybeSingle();

    if (!orgRow) {
      const { data: baseOrg } = await supabaseAdmin
        .from('organizations')
        .select('id, name, status, is_active, subscription_status, subscription_tier, founder_email')
        .eq('id', id)
        .maybeSingle();
      if (baseOrg) {
        const isBlocked =
          baseOrg.status?.toLowerCase() === 'blocked' ||
          baseOrg.subscription_status?.toLowerCase() === 'blocked';
        orgRow = {
          id: baseOrg.id,
          name: baseOrg.name,
          status: isBlocked ? 'Blocked' : baseOrg.is_active === false ? 'Suspended' : 'Active',
          tier: baseOrg.subscription_tier || 'free',
          billing_email: baseOrg.founder_email || null,
          trial_ends_at: null,
        };
      }
    }

    if (!orgRow) {
      return NextResponse.json({ success: false, error: 'Organization not found' }, { status: 404 });
    }

    if (action === 'change_tier') {
      const rawTier = String(body.tier || '').trim().toLowerCase();
      const targetTier = rawTier === 'free tier' ? 'free' : rawTier;
      if (!['free', 'pro', 'enterprise'].includes(targetTier)) {
        return NextResponse.json({ success: false, error: 'Invalid tier' }, { status: 400 });
      }

      const { data: pt } = await supabaseAdmin
        .from('pricing_tiers')
        .select('tier_name, monthly_price, max_startups, features')
        .ilike('tier_name', targetTier)
        .maybeSingle();

      const fallbackCost = targetTier === 'enterprise' ? 1299 : targetTier === 'pro' ? 499 : 0;
      const fallbackMax = targetTier === 'enterprise' ? 100 : targetTier === 'pro' ? 50 : 10;

      await supabaseAdmin
        .from('organizations')
        .update({
          subscription_tier: targetTier,
          max_startups_allowed: pt?.max_startups ?? fallbackMax,
          updated_at: nowIso,
        })
        .eq('id', id);

      const { data: existingSub } = await supabaseAdmin
        .from('organization_subscriptions')
        .select('id')
        .eq('organization_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingSub?.id) {
        await supabaseAdmin
          .from('organization_subscriptions')
          .update({
            tier: targetTier,
            monthly_cost: pt?.monthly_price ?? fallbackCost,
            max_startups: pt?.max_startups ?? fallbackMax,
            updated_at: nowIso,
          })
          .eq('id', existingSub.id);
      } else {
        await supabaseAdmin.from('organization_subscriptions').insert({
          organization_id: id,
          tier: targetTier,
          status: 'active',
          monthly_cost: pt?.monthly_price ?? fallbackCost,
          max_startups: pt?.max_startups ?? fallbackMax,
          billing_email: orgRow.billing_email || null,
        });
      }

      await supabaseAdmin.from('organization_activity_log').insert({
        organization_id: id,
        action: 'tier_changed',
        description: `Changed subscription tier to ${targetTier}`,
        triggered_by: user?.email || 'Super Admin',
        triggered_by_id: user?.id || null,
      });

      return NextResponse.json({ success: true, message: `Tier updated to ${targetTier}` });
    }

    if (action === 'send_reminder') {
      const { data: unpaid } = await supabaseAdmin
        .from('billing_invoices')
        .select('id, invoice_number, amount, due_date, payment_status')
        .eq('organization_id', id)
        .neq('payment_status', 'paid')
        .order('due_date', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!unpaid) {
        return NextResponse.json(
          { success: false, error: 'No unpaid invoice found for this organization' },
          { status: 400 }
        );
      }

      await supabaseAdmin.from('payment_reminders').insert({
        organization_id: id,
        invoice_id: unpaid.id,
        reminder_type: 'manual_super_admin',
        is_sent: true,
        sent_at: nowIso,
        email_sent_to: orgRow.billing_email || null,
      });

      await supabaseAdmin.from('organization_activity_log').insert({
        organization_id: id,
        action: 'payment_reminder_sent',
        description: `Payment reminder sent for ${unpaid.invoice_number} to ${orgRow.billing_email || 'billing contact'}`,
        triggered_by: user?.email || 'Super Admin',
        triggered_by_id: user?.id || null,
      });

      return NextResponse.json({
        success: true,
        message: `Reminder sent for ${unpaid.invoice_number}`,
      });
    }

    if (action === 'extend_trial') {
      const baseMs = orgRow.trial_ends_at
        ? Math.max(Date.now(), new Date(orgRow.trial_ends_at).getTime())
        : Date.now();
      const newEndIso = new Date(baseMs + 14 * 24 * 60 * 60 * 1000).toISOString();
      const newEndDate = newEndIso.slice(0, 10);

      const { data: existingSub } = await supabaseAdmin
        .from('organization_subscriptions')
        .select('id')
        .eq('organization_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingSub?.id) {
        await supabaseAdmin
          .from('organization_subscriptions')
          .update({
            trial_ends_at: newEndIso,
            trial_end_date: newEndDate,
            updated_at: nowIso,
          })
          .eq('id', existingSub.id);
      } else {
        await supabaseAdmin.from('organization_subscriptions').insert({
          organization_id: id,
          tier: (orgRow.tier || 'free').toLowerCase(),
          status: 'active',
          trial_ends_at: newEndIso,
          trial_end_date: newEndDate,
          billing_email: orgRow.billing_email || null,
        });
      }

      await supabaseAdmin.from('organization_activity_log').insert({
        organization_id: id,
        action: 'trial_extended',
        description: `Extended trial by 14 days (ends ${newEndDate})`,
        triggered_by: user?.email || 'Super Admin',
        triggered_by_id: user?.id || null,
      });

      return NextResponse.json({
        success: true,
        message: 'Trial extended by 14 days',
        trial_ends_at: newEndIso,
      });
    }

    if (action === 'toggle_block') {
      const nextStatus = orgRow.status === 'Blocked' ? 'Active' : 'Blocked';
      const isActive = nextStatus === 'Active';
      const reason = String(body.reason || '').trim();

      if (!isActive && !reason) {
        return NextResponse.json(
          { success: false, error: 'Block reason is required' },
          { status: 400 }
        );
      }

      const { error: orgUpdateErr } = await supabaseAdmin
        .from('organizations')
        .update({
          status: isActive ? 'active' : 'blocked',
          is_active: isActive,
          subscription_status: nextStatus.toLowerCase(),
          block_reason: isActive ? null : reason,
          blocked_at: isActive ? null : nowIso,
          updated_at: nowIso,
        })
        .eq('id', id);

      if (orgUpdateErr) {
        return NextResponse.json({ success: false, error: orgUpdateErr.message }, { status: 500 });
      }

      await Promise.all([
        supabaseAdmin
          .from('organization_subscriptions')
          .update({
            status: nextStatus.toLowerCase(),
            is_blocked: nextStatus === 'Blocked',
            blocked_at: nextStatus === 'Blocked' ? nowIso : null,
            updated_at: nowIso,
          })
          .eq('organization_id', id),
        supabaseAdmin.from('organization_activity_log').insert({
          organization_id: id,
          action: nextStatus === 'Blocked' ? 'org_blocked' : 'org_unblocked',
          description:
            nextStatus === 'Blocked'
              ? `Organization blocked by Super Admin. Reason: ${reason}`
              : 'Organization unblocked by Super Admin',
          triggered_by: user?.email || 'Super Admin',
          triggered_by_id: user?.id || null,
        }),
      ]);

      return NextResponse.json({
        success: true,
        status: nextStatus,
        block_reason: isActive ? null : reason,
        message: `Organization ${nextStatus === 'Blocked' ? 'blocked' : 'unblocked'}`,
      });
    }

    if (action === 'add_note') {
      const noteText = String(body.note || '').trim();
      if (!noteText) {
        return NextResponse.json({ success: false, error: 'Note text is required' }, { status: 400 });
      }

      const { data: insertedNote, error: noteErr } = await supabaseAdmin
        .from('org_notes')
        .insert({
          organization_id: id,
          author_id: user?.id || null,
          author_name: user?.email || 'Super Admin',
          note: noteText,
        })
        .select('id, note, author_name, created_at')
        .single();

      if (noteErr) {
        return NextResponse.json({ success: false, error: noteErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: insertedNote });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Action failed' },
      { status: 500 }
    );
  }
}
