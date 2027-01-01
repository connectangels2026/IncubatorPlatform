const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach((l) => {
  const m = l.match(/^([^#=]+)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, '');
});
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
(async () => {
  const email = 'ahadwaknis01@gmail.com';
  const { data: u, error: uErr } = await sb
    .from('users')
    .select('id,email,role,organization_id,first_login_done')
    .ilike('email', email);
  const { data: st, error: stErr } = await sb
    .from('startups')
    .select('id,startup_name,founder_id,founder_email,organization_id,startup_type,admission_status,status,deleted_at')
    .ilike('founder_email', email);
  const uids = (u || []).map((x) => x.id);
  let byUid = [];
  if (uids.length) {
    const r = await sb
      .from('startups')
      .select('id,startup_name,founder_id,founder_email,organization_id,startup_type,admission_status,status,deleted_at')
      .in('founder_id', uids);
    byUid = r.data || [];
  }
  const { data: apps, error: aErr } = await sb
    .from('applications')
    .select('id,applicant_email,application_type,status,startup_id,organization_id,created_at')
    .ilike('applicant_email', email)
    .order('created_at', { ascending: false });
  console.log(
    JSON.stringify(
      { users: u, uErr, startups_by_email: st, stErr, startups_by_founder_id: byUid, applications: apps, aErr },
      null,
      2
    )
  );
})();
