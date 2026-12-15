import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { CoIncubationService } from '@/modules/co_incubations/services';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { data: startup } = await supabaseAdmin
      .from('startups')
      .select('id, organization_id, founder_id, founder_email')
      .eq('id', id)
      .maybeSingle();

    if (!startup) {
      return NextResponse.json({ error: 'Startup not found' }, { status: 404 });
    }

    const role = user?.role?.toLowerCase() || '';
    const isSuperAdmin = role === 'super-admin' || role === 'super_admin';
    const isStaff = isSuperAdmin || role.includes('admin') || role.includes('incubator');

    const isOwner =
      Boolean(startup.founder_id && startup.founder_id === user?.id) ||
      Boolean(startup.founder_email && startup.founder_email.toLowerCase() === user?.email?.toLowerCase());

    if (!isStaff && !isOwner) {
      return NextResponse.json({ error: 'Forbidden: You do not have permission to view co-incubations for this startup' }, { status: 403 });
    }

    if (isOwner && !isStaff) {
      // Startup role: reads only its own active rows, without mou_*, equity_split, and responsibilities
      const list = await CoIncubationService.listForStartup(id, user!);
      return NextResponse.json({ success: true, startup_id: id, data: list });
    }

    // Incubator staff role: query all co-incubations for this startup
    const { orgId } = requireOrg(req);
    const { data: coincubations, error } = await supabaseAdmin
      .from('co_incubations')
      .select(`
        *,
        primary_incubator:organizations!co_incubations_primary_incubator_id_fkey(id, name, logo_url),
        co_incubator:organizations!co_incubations_co_incubator_id_fkey(id, name, logo_url)
      `)
      .eq('startup_id', id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const rows = coincubations || [];
    const missingMouIds = rows.filter((r: any) => !r.mou_document_url).map((r: any) => r.id);
    const mouMap = new Map<string, string>();
    if (missingMouIds.length > 0) {
      const { data: mouRows } = await supabaseAdmin
        .from('mous')
        .select('collab_id, file_url')
        .in('collab_id', missingMouIds);
      for (const m of mouRows || []) {
        if (m.collab_id && m.file_url && !mouMap.has(m.collab_id)) {
          mouMap.set(m.collab_id, m.file_url);
        }
      }
    }

    const enriched = rows.map((r: any) => ({
      ...r,
      mou_document_url: r.mou_document_url || mouMap.get(r.id) || null,
    }));

    return NextResponse.json({ success: true, startup_id: id, data: enriched });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const body = await req.json().catch(() => ({}));
    if (!body.co_incubator_id) {
      return NextResponse.json({ error: 'Partner incubator is required' }, { status: 400 });
    }

    const created = await CoIncubationService.requestCoIncubationFromStartup(
      {
        startup_id: id,
        co_incubator_id: body.co_incubator_id,
        shared_scope: body.shared_scope,
        message: body.message,
      },
      user!
    );

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 400;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
