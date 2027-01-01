import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const email = (user?.email || '').toLowerCase().trim();
    const [{ data: sa }, { data: usr }] = await Promise.all([
      supabaseAdmin
        .from('super_admins')
        .select('email, full_name, phone, profile_picture_url')
        .ilike('email', email)
        .maybeSingle(),
      supabaseAdmin
        .from('users')
        .select('id, email, full_name, phone, profile_picture_url')
        .ilike('email', email)
        .maybeSingle(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        email,
        full_name: sa?.full_name || usr?.full_name || 'Super Admin',
        phone: sa?.phone || usr?.phone || '',
        avatar_url: sa?.profile_picture_url || usr?.profile_picture_url || '',
        role: 'Super Admin',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load profile' },
      { status: 500 }
    );
  }
}

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  phone: z.string().trim().optional().or(z.literal('')),
  avatar_url: z.string().trim().optional().or(z.literal('')),
});

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const email = (user?.email || '').toLowerCase().trim();
    const nowIso = new Date().toISOString();
    const { full_name, phone, avatar_url } = parsed.data;

    const [saRes, usrRes] = await Promise.all([
      supabaseAdmin
        .from('super_admins')
        .update({
          full_name,
          phone: phone || null,
          profile_picture_url: avatar_url || null,
          updated_at: nowIso,
        })
        .ilike('email', email),
      supabaseAdmin
        .from('users')
        .update({
          full_name,
          phone: phone || null,
          profile_picture_url: avatar_url || null,
          updated_at: nowIso,
        })
        .ilike('email', email),
    ]);

    if (saRes.error && usrRes.error) {
      return NextResponse.json(
        { success: false, error: saRes.error.message || usrRes.error.message || 'Failed to update profile' },
        { status: 500 }
      );
    }

    if (user?.id) {
      await supabaseAdmin.auth.admin
        .updateUserById(user.id, {
          user_metadata: { full_name, avatar_url: avatar_url || undefined },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully',
      data: { full_name, phone: phone || '', avatar_url: avatar_url || '' },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update profile' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;
    if (!user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    if (body?.action === 'change_password') {
      const password = String(body.password || '');
      if (password.length < 8) {
        return NextResponse.json(
          { success: false, error: 'Password must be at least 8 characters' },
          { status: 400 }
        );
      }
      const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, { password });
      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, message: 'Password updated successfully' });
    }

    if (body?.action === 'signout_all') {
      const { error } = await supabaseAdmin.auth.admin.signOut(user.id, 'global');
      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, message: 'Signed out of all devices' });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Action failed' },
      { status: 500 }
    );
  }
}
