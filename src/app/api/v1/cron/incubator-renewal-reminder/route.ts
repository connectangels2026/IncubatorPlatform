import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function sendRenewalEmail(to: string, incubatorName: string, dueDate: string) {
  const subject = `Renew your Incubator One-Pager (${incubatorName})`;
  const text = `Your incubator one-pager for ${incubatorName} expired on ${dueDate}. Please upload a renewed PDF in your Incubator Profile.`;

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'noreply@arba360.io',
        to: [to],
        subject,
        text,
      }),
    }).catch(() => {});
  } else {
    console.log(`[RENEWAL EMAIL] To: ${to} | Subject: ${subject} | ${text}`);
  }
}

async function runHandler(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    const authHeader = req.headers.get('authorization') || '';
    const cronHeader = req.headers.get('x-cron-secret') || '';
    const isLocal =
      process.env.NODE_ENV !== 'production' &&
      ((req.headers.get('host') || '').includes('localhost') ||
        (req.headers.get('host') || '').includes('127.0.0.1'));

    if (!isLocal && (!secret || (authHeader !== `Bearer ${secret}` && cronHeader !== secret))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: dueOrgs, error } = await supabaseAdmin
      .from('organizations')
      .select('id, name, founder_email, auth_user_id, renewal_due_at, last_reminder_sent_at')
      .lte('renewal_due_at', now.toISOString())
      .or(`last_reminder_sent_at.is.null,last_reminder_sent_at.lt.${sevenDaysAgo}`);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let sent = 0;
    for (const org of dueOrgs || []) {
      if (org.founder_email) {
        await sendRenewalEmail(
          org.founder_email,
          org.name || 'Your Incubator',
          new Date(org.renewal_due_at).toLocaleDateString('en-US')
        );
      }

      if (org.auth_user_id) {
        await supabaseAdmin.from('notifications').insert({
          organization_id: org.id,
          recipient_id: org.auth_user_id,
          title: 'Please renew your incubator one-pager',
          message: 'Your annual incubator one-pager has expired. Please upload a renewed PDF.',
          notification_type: 'incubator_renewal_reminder',
          is_read: false,
        });
      }

      await supabaseAdmin
        .from('organizations')
        .update({ last_reminder_sent_at: now.toISOString() })
        .eq('id', org.id);

      sent++;
    }

    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: expiringMous } = await supabaseAdmin
      .from('mous')
      .select('id, title, party_a_id, party_b_id, end_date')
      .eq('status', 'active')
      .lte('end_date', thirtyDaysAhead)
      .gte('end_date', now.toISOString().slice(0, 10));

    let mouReminders = 0;
    for (const mou of expiringMous || []) {
      const orgIds = [mou.party_a_id, mou.party_b_id].filter(Boolean);
      for (const orgId of orgIds) {
        const { data: orgRec } = await supabaseAdmin
          .from('organizations')
          .select('auth_user_id')
          .eq('id', orgId)
          .maybeSingle();
        if (orgRec?.auth_user_id) {
          await supabaseAdmin.from('notifications').insert({
            organization_id: orgId,
            recipient_id: orgRec.auth_user_id,
            title: `MOU expiring soon: ${mou.title}`,
            message: `MOU "${mou.title}" ends on ${mou.end_date}. Please review or renew it in Profile → MOU.`,
            notification_type: 'mou_expiring_soon',
            related_entity_type: 'mou',
            related_entity_id: mou.id,
            is_read: false,
          });
          mouReminders++;
        }
      }
    }

    return NextResponse.json({ success: true, sent, mouReminders });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return runHandler(req);
}

export async function POST(req: NextRequest) {
  return runHandler(req);
}
