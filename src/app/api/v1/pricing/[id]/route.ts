import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import {
  requireSuperAdmin,
  featureFlagsSchema,
  tierStatusSchema,
  computeFinalPrice,
  parseQuota,
} from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

const CORE_TIER_NAMES = new Set([
  'free',
  'free_tier',
  'pro',
  'incubator_pro',
  'enterprise',
  'enterprise_cluster',
]);

const updateTierSchema = z.object({
  display_name: z.string().trim().min(1).max(100).optional(),
  monthly_price: z.number().finite().min(0).optional(),
  actual_price: z.number().finite().min(0).optional(),
  discount_percent: z.number().finite().min(0).max(100).optional(),
  annual_price: z.number().finite().min(0).nullable().optional(),
  currency: z.string().trim().min(3).max(3).optional(),
  max_startups: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_mentors: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_users: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  is_active: z.boolean().optional(),
  status: tierStatusSchema.optional(),
  display_order: z.number().int().optional(),
  features: featureFlagsSchema.optional(),
});

const patchStatusSchema = z.object({
  status: tierStatusSchema,
});

interface Params {
  params: Promise<{ id: string }>;
}

function normalizeRow(row: any, fallback?: { actual_price?: number; discount_percent?: number; status?: string }) {
  const status =
    row.status === 'draft' || row.status === 'published' || row.status === 'unpublished'
      ? row.status
      : fallback?.status || (row.is_active === false ? 'unpublished' : 'published');
  const monthlyPrice = Number(row.monthly_price ?? 0);
  const actualPrice =
    row.actual_price !== null && row.actual_price !== undefined
      ? Number(row.actual_price)
      : fallback?.actual_price ?? monthlyPrice;
  const discountPercent =
    row.discount_percent !== null && row.discount_percent !== undefined
      ? Number(row.discount_percent)
      : fallback?.discount_percent ?? 0;
  return {
    ...row,
    monthly_price: monthlyPrice,
    actual_price: actualPrice,
    discount_percent: discountPercent,
    price: monthlyPrice,
    status,
    is_active: status === 'published',
  };
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const body = await req.json();
    const parsed = updateTierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (v.display_name !== undefined) updates.display_name = v.display_name;
    if (v.annual_price !== undefined) updates.annual_price = v.annual_price;
    if (v.currency !== undefined) updates.currency = v.currency.toUpperCase();
    if (v.max_startups !== undefined) updates.max_startups = parseQuota(v.max_startups);
    if (v.max_mentors !== undefined) updates.max_mentors = parseQuota(v.max_mentors);
    if (v.max_users !== undefined) updates.max_users = parseQuota(v.max_users);
    if (v.description !== undefined) updates.description = v.description;
    if (v.display_order !== undefined) updates.display_order = v.display_order;

    // Recalculate final price server-side from actual_price and discount_percent
    let computedActual: number | undefined;
    let computedDiscount: number | undefined;
    if (v.actual_price !== undefined || v.discount_percent !== undefined) {
      const { data: existingPrice } = await supabaseAdmin
        .from('pricing_tiers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      computedActual =
        v.actual_price !== undefined
          ? v.actual_price
          : Number(existingPrice?.actual_price ?? existingPrice?.monthly_price ?? 0);
      computedDiscount =
        v.discount_percent !== undefined
          ? Math.min(100, Math.max(0, v.discount_percent))
          : Number(existingPrice?.discount_percent ?? 0);
      updates.actual_price = computedActual;
      updates.discount_percent = computedDiscount;
      updates.monthly_price = computeFinalPrice(computedActual, computedDiscount);
    } else if (v.monthly_price !== undefined) {
      updates.monthly_price = v.monthly_price;
      updates.actual_price = v.monthly_price;
      updates.discount_percent = 0;
      computedActual = v.monthly_price;
      computedDiscount = 0;
    }

    let targetStatus: string | undefined = v.status;
    if (targetStatus !== undefined) {
      updates.status = targetStatus;
      updates.is_active = targetStatus === 'published';
    } else if (v.is_active !== undefined) {
      targetStatus = v.is_active ? 'published' : 'unpublished';
      updates.status = targetStatus;
      updates.is_active = v.is_active;
    }

    // Replace features map directly so deleted custom feature flags are actually removed
    if (v.features !== undefined) {
      updates.features = v.features;
    }

    let result = await supabaseAdmin
      .from('pricing_tiers')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    const optionalCols = ['actual_price', 'discount_percent', 'status'];
    while (result.error) {
      const msg = String(result.error.message || '');
      const missingCol = optionalCols.find((col) => msg.includes(col));
      if (!missingCol || !(missingCol in updates)) break;
      delete updates[missingCol];
      result = await supabaseAdmin
        .from('pricing_tiers')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();
    }

    if (result.error) {
      return NextResponse.json({ success: false, error: result.error.message }, { status: 500 });
    }
    if (!result.data) {
      return NextResponse.json({ success: false, error: 'Pricing tier not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: normalizeRow(result.data, {
        actual_price: computedActual,
        discount_percent: computedDiscount,
        status: targetStatus,
      }),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update pricing tier' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const body = await req.json();
    const parsed = patchStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Status must be draft, published, or unpublished.' },
        { status: 400 }
      );
    }

    const nextStatus = parsed.data.status;
    const updates: Record<string, any> = {
      status: nextStatus,
      is_active: nextStatus === 'published',
      updated_at: new Date().toISOString(),
    };

    let result = await supabaseAdmin
      .from('pricing_tiers')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (result.error && String(result.error.message || '').includes('status')) {
      delete updates.status;
      result = await supabaseAdmin
        .from('pricing_tiers')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();
    }

    if (result.error) {
      return NextResponse.json({ success: false, error: result.error.message }, { status: 500 });
    }
    if (!result.data) {
      return NextResponse.json({ success: false, error: 'Pricing tier not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: normalizeRow(result.data, { status: nextStatus }),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update tier status' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const { id } = await params;

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('pricing_tiers')
      .select('id, tier_name, display_name')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json({ success: false, error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Pricing tier not found' }, { status: 404 });
    }

    if (CORE_TIER_NAMES.has(String(existing.tier_name || '').toLowerCase())) {
      return NextResponse.json(
        { success: false, error: 'Core platform tiers cannot be deleted. Unpublish them instead.' },
        { status: 409 }
      );
    }

    const { count: activeTenantCount } = await supabaseAdmin
      .from('organizations')
      .select('id', { count: 'exact', head: true })
      .eq('subscription_tier', existing.tier_name)
      .eq('is_active', true);

    if ((activeTenantCount ?? 0) > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete "${existing.display_name}" while ${activeTenantCount} active organization(s) are subscribed to it.`,
        },
        { status: 409 }
      );
    }

    const { error: deleteError } = await supabaseAdmin
      .from('pricing_tiers')
      .delete()
      .eq('id', id);

    if (deleteError) {
      return NextResponse.json({ success: false, error: deleteError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Pricing tier deleted successfully' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete pricing tier' },
      { status: 500 }
    );
  }
}
