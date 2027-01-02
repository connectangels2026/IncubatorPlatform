import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function POST(req: NextRequest) {
  try {
    const { password, email, access_token, mark_only } = await req.json();

    if (!password && !mark_only) {
      return NextResponse.json({ error: 'New password is required' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();

    // 1. If email is provided, update user password (unless already updated client-side) and mark registered
    if (email) {
      const { data: usersData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (listError) {
        return NextResponse.json({ error: listError.message }, { status: 500 });
      }

      const targetUser = usersData?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (!targetUser) {
        return NextResponse.json({ error: `User with email ${email} not found` }, { status: 404 });
      }

      if (!mark_only && password) {
        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(targetUser.id, {
          password,
          email_confirm: true,
          user_metadata: { ...(targetUser.user_metadata || {}), first_login_done: true },
        });

        if (updateError) {
          return NextResponse.json({ error: updateError.message }, { status: 400 });
        }
      } else {
        await supabaseAdmin.auth.admin
          .updateUserById(targetUser.id, {
            user_metadata: { ...(targetUser.user_metadata || {}), first_login_done: true },
          })
          .catch(() => {});
      }

      // Track password setup / registration in public.users so Incubator Invite button switches to Registered
      await supabaseAdmin
        .from('users')
        .update({ last_login_at: nowIso, email_verified: true, first_login_done: true, must_change_password: false })
        .or(`id.eq.${targetUser.id},email.ilike.${email.trim().toLowerCase()}`);

      return NextResponse.json({
        success: true,
        message: `Password updated successfully for ${email}. You can now log in with the new password.`,
        user_id: targetUser.id,
      }, { status: 200 });
    }

    // 2. If access_token or Authorization header is provided
    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
    const token = (authHeader ? authHeader.replace(/^(Bearer\s*)+/i, '').trim() : '') || access_token;

    if (token && !token.startsWith('mock-')) {
      const client = createClient(supabaseUrl, supabaseKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });

      if (!mark_only && password) {
        const { error } = await client.auth.updateUser({ password });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: error.status || 400 });
        }
      }

      const { data: tokenUser } = await client.auth.getUser();
      let redirectTo: string | null = null;
      if (tokenUser?.user?.id) {
        await supabaseAdmin.auth.admin
          .updateUserById(tokenUser.user.id, {
            user_metadata: { ...(tokenUser.user.user_metadata || {}), first_login_done: true },
          })
          .catch(() => {});
        await supabaseAdmin
          .from('users')
          .update({ last_login_at: nowIso, email_verified: true, first_login_done: true, must_change_password: false })
          .eq('id', tokenUser.user.id);
        const { data: invProfile } = await supabaseAdmin
          .from('investor_profiles')
          .select('id, status')
          .eq('user_id', tokenUser.user.id)
          .maybeSingle();
        if (invProfile?.id && invProfile.status === 'approved') {
          redirectTo = `/investor/${invProfile.id}/dashboard`;
        }
      }

      return NextResponse.json({ success: true, message: 'Password updated successfully', redirect_to: redirectTo }, { status: 200 });
    }

    // 3. Fallback for mock dev test
    return NextResponse.json({
      success: true,
      message: 'Password updated successfully (dev mock)',
    }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
