import { NextRequest, NextResponse } from 'next/server';
import { randomInt } from 'crypto';
import { createClient } from '@supabase/supabase-js';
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
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const sp = req.nextUrl.searchParams;
    const search = (sp.get('search') || '').trim();
    const tier = sp.get('tier') || 'All';
    const status = sp.get('status') || 'All';
    const payment = sp.get('payment') || 'All';
    const sort = sp.get('sort') || 'recent';
    const isExportAll = sp.get('export') === 'true';
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
    const limit = isExportAll
      ? 5000
      : Math.min(100, Math.max(1, parseInt(sp.get('limit') || '10', 10) || 10));
    const from = isExportAll ? 0 : (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabaseAdmin
      .from('super_admin_organizations_view')
      .select('*', { count: 'exact' });

    if (search) {
      query = query.or(`name.ilike.%${search}%,admin_email.ilike.%${search}%`);
    }
    if (tier !== 'All') {
      query = query.eq('tier', tier);
    }
    if (status !== 'All') {
      query = query.eq('status', status);
    }
    if (payment !== 'All') {
      query = query.eq('payment_status', payment);
    }

    if (sort === 'name_asc') {
      query = query.order('name', { ascending: true });
    } else if (sort === 'startups_desc') {
      query = query.order('startups_count', { ascending: false });
    } else if (sort === 'users_desc') {
      query = query.order('users_count', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    query = query.range(from, to);

    const [{ data, count, error }, { data: tiers }] = await Promise.all([
      query,
      supabaseAdmin
        .from('pricing_tiers')
        .select('tier_name, display_name, monthly_price')
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
    ]);

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data || [],
      pricing_tiers: tiers || [],
      total: count ?? 0,
      page,
      limit,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load organizations' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const { ids, status, note, organization_id } = body || {};

    if (note && organization_id) {
      const { error: logErr } = await supabaseAdmin
        .from('organization_activity_log')
        .insert({
          organization_id,
          action: 'super_admin_note',
          description: String(note).trim(),
          triggered_by: user?.email || 'Root Admin',
          triggered_by_id: user?.id || null,
        });
      if (logErr) {
        return NextResponse.json({ success: false, error: logErr.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    const targetIds: string[] = Array.isArray(ids)
      ? ids
      : organization_id
        ? [organization_id]
        : [];
    if (targetIds.length === 0 || !status) {
      return NextResponse.json(
        { success: false, error: 'organization_id/ids and status are required' },
        { status: 400 }
      );
    }

    const isActive = status === 'Active';
    const subStatus = status.toLowerCase();

    const { error: orgErr } = await supabaseAdmin
      .from('organizations')
      .update({
        is_active: isActive,
        subscription_status: subStatus,
        updated_at: new Date().toISOString(),
      })
      .in('id', targetIds);

    if (orgErr) {
      return NextResponse.json({ success: false, error: orgErr.message }, { status: 500 });
    }

    await supabaseAdmin
      .from('organization_subscriptions')
      .update({
        status: subStatus,
        is_blocked: status === 'Blocked',
        updated_at: new Date().toISOString(),
      })
      .in('organization_id', targetIds);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update organization' },
      { status: 500 }
    );
  }
}

const createOrgSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters'),
  org_type: z.enum(['Incubator', 'Accelerator']).default('Incubator'),
  logo_url: z.string().trim().optional().or(z.literal('')),
  website: z.string().trim().optional().or(z.literal('')),
  admin_name: z.string().trim().min(2, 'Admin full name is required'),
  admin_email: z.string().trim().email('Valid admin email is required'),
  phone: z.string().trim().optional().or(z.literal('')),
  address: z.string().trim().optional().or(z.literal('')),
  tier: z.string().trim().min(1, 'Subscription tier is required'),
  trial_days: z.coerce.number().int().min(0).max(365).default(14),
  billing_email: z.string().trim().email('Valid billing email is required').optional().or(z.literal('')),
  status: z.enum(['Active', 'Suspended']).default('Active'),
});

export async function POST(req: NextRequest) {
  let createdAuthUserId: string | null = null;
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const rawBody = await req.json();
    const parsed = createOrgSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const cleanEmail = v.admin_email.toLowerCase();
    const orgNameCleaned = v.name.replace(/[^a-zA-Z0-9]/g, '');
    if (!orgNameCleaned) {
      return NextResponse.json(
        { success: false, error: 'Organization name must contain alphanumeric characters for password generation' },
        { status: 400 }
      );
    }
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const random8 = Array.from({ length: 8 }, () => charset[randomInt(0, charset.length)]).join('');
    const generatedPassword = `${orgNameCleaned}@${random8}`;

    // Pre-check duplicate org name or admin email
    const [{ data: dupOrg }, { data: dupUser }] = await Promise.all([
      supabaseAdmin
        .from('organizations')
        .select('id')
        .ilike('name', v.name)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('users')
        .select('id')
        .ilike('email', cleanEmail)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle(),
    ]);

    if (dupOrg) {
      return NextResponse.json(
        { success: false, error: `An organization named "${v.name}" already exists.` },
        { status: 409 }
      );
    }
    if (dupUser) {
      return NextResponse.json(
        { success: false, error: `An account with email "${cleanEmail}" already exists.` },
        { status: 409 }
      );
    }

    // 1. Create auth user (no invite email)
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: generatedPassword,
      email_confirm: true,
      user_metadata: { full_name: v.admin_name, role: 'admin' },
    });

    if (authErr || !authData?.user?.id) {
      const msg = authErr?.message || 'Failed to create admin auth user';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return NextResponse.json({ success: false, error: msg }, { status });
    }

    createdAuthUserId = authData.user.id;

    // Verify login works with temporary anon client on server
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
      return NextResponse.json(
        { success: false, error: 'Server configuration error: Missing Supabase env credentials' },
        { status: 500 }
      );
    }
    const tempAnonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: verifyData, error: verifyErr } = await tempAnonClient.auth.signInWithPassword({
      email: cleanEmail,
      password: generatedPassword,
    });
    await tempAnonClient.auth.signOut().catch(() => {});

    if (verifyErr || !verifyData?.user) {
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
      return NextResponse.json(
        {
          success: false,
          error: verifyErr?.message || 'Created admin account failed login verification',
        },
        { status: 400 }
      );
    }

    const slugBase = v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'org';
    const slug = `${slugBase}-${Date.now().toString().slice(-4)}`;

    // 2. Atomic DB transaction via RPC
    const { data: newOrgId, error: rpcErr } = await supabaseAdmin.rpc(
      'create_organization_with_admin',
      {
        p_admin_user_id: createdAuthUserId,
        p_org_name: v.name,
        p_org_slug: slug,
        p_org_type: v.org_type,
        p_logo_url: v.logo_url || '',
        p_website: v.website || '',
        p_admin_name: v.admin_name,
        p_admin_email: cleanEmail,
        p_phone: v.phone || '',
        p_address: v.address || '',
        p_tier: v.tier,
        p_trial_days: v.trial_days,
        p_billing_email: v.billing_email || cleanEmail,
        p_status: v.status,
      }
    );

    if (rpcErr || !newOrgId) {
      // Rollback created auth user so no partial/orphan records exist
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
      return NextResponse.json(
        { success: false, error: rpcErr?.message || 'Failed to create organization records' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        id: newOrgId,
        credentials: {
          email: cleanEmail,
          password: generatedPassword,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (createdAuthUserId) {
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create organization' },
      { status: 500 }
    );
  }
}
