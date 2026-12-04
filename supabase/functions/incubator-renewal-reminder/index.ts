// @ts-nocheck
// Supabase Edge Function: daily incubator one-pager renewal reminder
// Deploy with: supabase functions deploy incubator-renewal-reminder
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: orgs, error } = await supabase
    .from('organizations')
    .select('id, name, founder_email, renewal_due_at, last_reminder_sent_at')
    .lte('renewal_due_at', now.toISOString())
    .or(`last_reminder_sent_at.is.null,last_reminder_sent_at.lt.${sevenDaysAgo}`);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  let sent = 0;

  for (const org of orgs ?? []) {
    if (org.founder_email && resendKey) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: Deno.env.get('EMAIL_FROM') ?? 'noreply@arba360.io',
          to: [org.founder_email],
          subject: `Renew your Incubator One-Pager (${org.name ?? 'Incubator'})`,
          text: `Your incubator one-pager expired on ${org.renewal_due_at}. Please upload a renewed PDF in your Incubator Profile.`,
        }),
      });
    }

    await supabase
      .from('organizations')
      .update({ last_reminder_sent_at: now.toISOString() })
      .eq('id', org.id);
    sent++;
  }

  return new Response(JSON.stringify({ success: true, sent }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
