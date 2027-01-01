import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import {
  requireSuperAdmin,
  createTierSchema,
  computeFinalPrice,
  parseQuota,
  slugifyTierName,
} from '@/backend/lib/pricingApi';

export const dynamic = 'force-dynamic';

function normalizeTierRow(row: any, tenantCount = 0) {
  const status =
    row.status === 'draft' || row.status === 'published' || row.status === 'unpublished'
      ? row.status
      : row.is_active === false
      ? 'unpublished'
      : 'published';
  const monthlyPrice = Number(row.monthly_price ?? 0);
  const actualPrice =
    row.actual_price !== null && row.actual_price !== undefined
      ? Number(row.actual_price)
      : monthlyPrice;
  const discountPercent =
    row.discount_percent !== null && row.discount_percent !== undefined
      ? Number(row.discount_percent)
      : 0;
  return {
    ...row,
    monthly_price: monthlyPrice,
    actual_price: actualPrice,
    discount_percent: discountPercent,
    price: monthlyPrice,
    status,
    is_active: status === 'published',
    tenant_count: tenantCount,
  };
}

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
      supabaseAdmin.from('organizations').select('subscription_tier, is_active'),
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

    const enriched = (data || []).map((row: any) =>
      normalizeTierRow(row, countByTier[String(row.tier_name || '').toLowerCase().trim()] || 0)
    );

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
    const actualPrice = v.actual_price ?? v.monthly_price ?? 0;
    const discountPercent = Math.min(100, Math.max(0, v.discount_percent ?? 0));
    const finalPrice = computeFinalPrice(actualPrice, discountPercent);
    const status = v.status ?? 'draft';
    const isActive = status === 'published';

    const insertPayload: Record<string, any> = {
      tier_name: tierName,
      display_name: v.display_name,
      monthly_price: finalPrice,
      actual_price: actualPrice,
      discount_percent: discountPercent,
      annual_price: v.annual_price ?? null,
      currency: (v.currency || 'INR').toUpperCase(),
      max_startups: parseQuota(v.max_startups),
      max_mentors: parseQuota(v.max_mentors),
      max_users: parseQuota(v.max_users),
      description: v.description || null,
      status,
      is_active: isActive,
      display_order: v.display_order ?? 100,
      features: v.features && typeof v.features === 'object' ? v.features : {},
      created_by: user?.id || null,
    };

    let result = await supabaseAdmin
      .from('pricing_tiers')
      .insert(insertPayload)
      .select('*')
      .single();

    // Fallback if lifecycle migration columns haven't been added to the DB yet
    const optionalCols = ['actual_price', 'discount_percent', 'status'];
    while (result.error) {
      const msg = String(result.error.message || '');
      const missingCol = optionalCols.find((col) => msg.includes(col));
      if (!missingCol || !(missingCol in insertPayload)) break;
      delete insertPayload[missingCol];
      result = await supabaseAdmin
        .from('pricing_tiers')
        .insert(insertPayload)
        .select('*')
        .single();
    }

    if (result.error) {
      if (result.error.code === '23505') {
        return NextResponse.json(
          { success: false, error: `A pricing tier with slug "${tierName}" already exists.` },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: false, error: result.error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        success: true,
        data: normalizeTierRow(
          {
            ...result.data,
            actual_price: result.data.actual_price ?? actualPrice,
            discount_percent: result.data.discount_percent ?? discountPercent,
            status: result.data.status ?? status,
          },
          0
        ),
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create pricing tier' },
      { status: 500 }
    );
  }
}
