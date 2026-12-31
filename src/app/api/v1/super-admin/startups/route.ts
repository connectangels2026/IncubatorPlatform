import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { requireSuperAdmin } from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { data, error } = await supabaseAdmin
      .from('startups')
      .select(`
        *,
        organization:organizations (
          id,
          name,
          slug
        )
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      total: (data || []).length,
      data: data || [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load startups' },
      { status: 500 }
    );
  }
}

const patchStartupSchema = z.object({
  id: z.string().min(1, 'Startup id is required'),
  organization_id: z.string().uuid().optional().nullable(),
  status: z.enum(['active', 'inactive', 'graduated', 'archived']).optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const parsed = patchStartupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const { id, organization_id, status } = parsed.data;
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (organization_id !== undefined) updates.organization_id = organization_id;
    if (status !== undefined) updates.status = status;

    const { data, error } = await supabaseAdmin
      .from('startups')
      .update(updates)
      .eq('id', id)
      .select(`
        *,
        organization:organizations (
          id,
          name,
          slug
        )
      `)
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update startup' },
      { status: 500 }
    );
  }
}
