import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { requireSuperAdmin } from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']);

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'No image file provided' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ success: false, error: 'Image must be 2MB or smaller' }, { status: 400 });
    }
    if (file.type && !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ success: false, error: 'Unsupported image format. Use PNG, JPG, or WEBP.' }, { status: 400 });
    }

    const ext = (file.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
    const path = `avatars/super-admin-${user?.id || 'admin'}-${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from('org-logos')
      .upload(path, buffer, {
        contentType: file.type || 'image/png',
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { success: false, error: uploadError.message || 'Storage upload failed' },
        { status: 500 }
      );
    }

    const { data: pub } = supabaseAdmin.storage.from('org-logos').getPublicUrl(path);
    const avatarUrl = pub?.publicUrl || '';

    const email = (user?.email || '').toLowerCase().trim();
    const nowIso = new Date().toISOString();
    const [saRes, usrRes] = await Promise.all([
      supabaseAdmin
        .from('super_admins')
        .update({ profile_picture_url: avatarUrl, updated_at: nowIso })
        .ilike('email', email),
      supabaseAdmin
        .from('users')
        .update({ profile_picture_url: avatarUrl, updated_at: nowIso })
        .ilike('email', email),
    ]);

    if (saRes.error && usrRes.error) {
      return NextResponse.json(
        { success: false, error: saRes.error.message || usrRes.error.message || 'Failed to save avatar URL' },
        { status: 500 }
      );
    }

    if (user?.id) {
      await supabaseAdmin.auth.admin
        .updateUserById(user.id, { user_metadata: { ...(user as any).user_metadata, avatar_url: avatarUrl } })
        .catch(() => {});
    }

    return NextResponse.json({ success: true, avatar_url: avatarUrl });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to upload avatar' },
      { status: 500 }
    );
  }
}
