import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { verifyAuth } from '@/backend/middleware/auth';
import { isOnePagerUpdateDue } from '@/shared/compliance';

export const dynamic = 'force-dynamic';

async function isAuthorizedCron(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization') || '';
  const cronHeader = req.headers.get('x-cron-secret') || '';

  if (secret && (authHeader === `Bearer ${secret}` || cronHeader === secret)) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production') {
    const host = req.headers.get('host') || '';
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const { user } = await verifyAuth(req);
      if (user) return true;
    }
  }

  return false;
}

async function handleReminderCron(req: NextRequest) {
  try {
    if (!(await isAuthorizedCron(req))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: startups, error } = await supabaseAdmin
      .from('startups')
      .select('id, startup_name, name, organization_id, founder_id, one_pager_updated_at')
      .is('deleted_at', null);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const dueStartups = (startups || []).filter(
      (s: any) => s.founder_id && s.organization_id && isOnePagerUpdateDue(s.one_pager_updated_at)
    );

    if (dueStartups.length === 0) {
      return NextResponse.json({ success: true, sent: 0, skipped: 0 });
    }

    const yearStart = `${new Date().getUTCFullYear()}-01-01T00:00:00.000Z`;
    const { data: existingYearNotifs } = await supabaseAdmin
      .from('notifications')
      .select('recipient_id, related_entity_id')
      .eq('title', 'Please update your one-pager')
      .gte('created_at', yearStart);

    const alreadySentStartupIds = new Set(
      (existingYearNotifs || []).map((n: any) => n.related_entity_id).filter(Boolean)
    );
    const alreadySentRecipientIds = new Set(
      (existingYearNotifs || []).map((n: any) => n.recipient_id).filter(Boolean)
    );

    const toInsert = dueStartups
      .filter(
        (s: any) => !alreadySentStartupIds.has(s.id) && !alreadySentRecipientIds.has(s.founder_id)
      )
      .map((s: any) => ({
        organization_id: s.organization_id,
        recipient_id: s.founder_id,
        title: 'Please update your one-pager',
        message: `Your one-pager for ${s.startup_name || s.name || 'your startup'} has not been updated in over 12 months. Please review and save your profile.`,
        notification_type: 'one_pager_reminder',
        related_entity_type: 'startup',
        related_entity_id: s.id,
        is_read: false,
      }));

    if (toInsert.length > 0) {
      const { error: insErr } = await supabaseAdmin.from('notifications').insert(toInsert);
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      sent: toInsert.length,
      skipped: dueStartups.length - toInsert.length,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handleReminderCron(req);
}

export async function POST(req: NextRequest) {
  return handleReminderCron(req);
}
