import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { requireSuperAdmin, featureFlagsSchema, parseQuota } from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

const CORE_TIER_NAMES = new Set(['free', 'free_tier', 'pro', 'incubator_pro', 'enterprise', 'enterprise_cluster']);

const updateTierSchema = z.object({
  display_name: z.string().trim().min(1).max(100).optional(),
  monthly_price: z.number().finite().min(0).optional(),
  annual_price: z.number().finite().min(0).nullable().optional(),
  currency: z.string().trim().min(3).max(3).optional(),
  max_startups: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_mentors: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_users: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  is_active: z.boolean().optional(),
  display_order: z.number().int().optional(),
  features: featureFlagsSchema.optional(),
});

interface Params {
  params: Promise<{ id: string }>;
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
    if (v.monthly_price !== undefined) updates.monthly_price = v.monthly_price;
    if (v.annual_price !== undefined) updates.annual_price = v.annual_price;
    if (v.currency !== undefined) updates.currency = v.currency.toUpperCase();
    if (v.max_startups !== undefined) updates.max_startups = parseQuota(v.max_startups);
    if (v.max_mentors !== undefined) updates.max_mentors = parseQuota(v.max_mentors);
    if (v.max_users !== undefined) updates.max_users = parseQuota(v.max_users);
    if (v.description !== undefined) updates.description = v.description;
    if (v.is_active !== undefined) updates.is_active = v.is_active;
    if (v.display_order !== undefined) updates.display_order = v.display_order;

    if (v.features !== undefined) {
      const { data: existing } = await supabaseAdmin
        .from('pricing_tiers')
        .select('features')
        .eq('id', id)
        .maybeSingle();

      const currentFeatures =
        existing?.features && typeof existing.features === 'object' && !Array.isArray(existing.features)
          ? (existing.features as Record<string, any>)
          : {};

      updates.features = {
        ...currentFeatures,
        ...(v.features.csv_export !== undefined ? { csv_export: v.features.csv_export } : {}),
        ...(v.features.mentorship !== undefined ? { mentorship: v.features.mentorship } : {}),
        ...(v.features.ai_features !== undefined ? { ai_features: v.features.ai_features } : {}),
        ...(v.features.api_access !== undefined ? { api_access: v.features.api_access } : {}),
        ...(v.features.reports !== undefined ? { reports: v.features.reports } : {}),
        ...(v.features.evaluations !== undefined ? { evaluations: v.features.evaluations } : {}),
      };
    }

    const { data, error } = await supabaseAdmin
      .from('pricing_tiers')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ success: false, error: 'Pricing tier not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update pricing tier' },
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
        { success: false, error: 'Core platform tiers cannot be deleted. Toggle them OFF instead.' },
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
