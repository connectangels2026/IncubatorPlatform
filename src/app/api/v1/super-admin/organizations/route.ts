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
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(sp.get('limit') || '10', 10) || 10));
    const from = (page - 1) * limit;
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

    const { data, count, error } = await query;
    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data || [],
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
