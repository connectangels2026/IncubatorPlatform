import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import {
  requireSuperAdmin,
  createTierSchema,
  parseQuota,
  slugifyTierName,
} from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const [{ data, error }, { data: orgs }] = await Promise.all([
      supabaseAdmin
        .from('pricing_tiers')
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('organizations')
        .select('subscription_tier, is_active'),
    ]);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const countByTier: Record<string, number> = {};
    for (const org of orgs || []) {
      if (org.is_active === false) continue;
      const key = String(org.subscription_tier || 'free').toLowerCase().trim();
      countByTier[key] = (countByTier[key] || 0) + 1;
    }

    const enriched = (data || []).map((row: any) => ({
      ...row,
      tenant_count: countByTier[String(row.tier_name || '').toLowerCase().trim()] || 0,
    }));

    return NextResponse.json({ success: true, data: enriched });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load pricing tiers' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await requireSuperAdmin(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const parsed = createTierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const tierName = v.tier_name ? slugifyTierName(v.tier_name) : slugifyTierName(v.display_name);

    const { data, error } = await supabaseAdmin
      .from('pricing_tiers')
      .insert({
        tier_name: tierName,
        display_name: v.display_name,
        monthly_price: v.monthly_price,
        annual_price: v.annual_price ?? null,
        currency: (v.currency || 'INR').toUpperCase(),
        max_startups: parseQuota(v.max_startups),
        max_mentors: parseQuota(v.max_mentors),
        max_users: parseQuota(v.max_users),
        description: v.description || null,
        is_active: v.is_active ?? true,
        display_order: v.display_order ?? 100,
        features: {
          csv_export: Boolean(v.features?.csv_export),
          mentorship: Boolean(v.features?.mentorship),
          ai_features: Boolean(v.features?.ai_features),
          api_access: Boolean(v.features?.api_access),
          reports: Boolean(v.features?.reports),
          evaluations: Boolean(v.features?.evaluations),
        },
        created_by: user?.id || null,
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { success: false, error: `A pricing tier with slug "${tierName}" already exists.` },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: { ...data, tenant_count: 0 } }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create pricing tier' },
      { status: 500 }
    );
  }
}
