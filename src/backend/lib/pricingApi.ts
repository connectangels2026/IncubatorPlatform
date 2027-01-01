import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuth } from '@/backend/middleware/auth';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export async function requireSuperAdmin(req: NextRequest) {
  const { user, errorResponse } = await verifyAuth(req);
  if (errorResponse) return { user: null, errorResponse };
  const isSA = await isSuperAdminEmail(user?.email);
  const role = (user?.role || '').toLowerCase();
  if (!isSA && role !== 'super-admin' && role !== 'super_admin') {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required' },
        { status: 403 }
      ),
    };
  }
  return { user, errorResponse: null };
}

import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const featureFlagsSchema = z.record(z.string(), z.boolean());

export const tierStatusSchema = z.enum(['draft', 'published', 'unpublished']);

export function computeFinalPrice(actualPrice: number, discountPercent = 0): number {
  const safeActual = Number.isFinite(actualPrice) && actualPrice >= 0 ? actualPrice : 0;
  const safeDiscount = Number.isFinite(discountPercent)
    ? Math.min(100, Math.max(0, discountPercent))
    : 0;
  return Math.round(safeActual * (1 - safeDiscount / 100));
}

export async function checkOrgQuota(
  orgId: string,
  resource: 'startups' | 'mentors'
): Promise<{ allowed: boolean; limit: number | null; current: number; errorResponse?: NextResponse }> {
  try {
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('subscription_tier, max_startups_allowed, max_mentors_allowed')
      .eq('id', orgId)
      .maybeSingle();

    const tierKey = String(org?.subscription_tier || 'free').toLowerCase().trim();
    const { data: tier } = await supabaseAdmin
      .from('pricing_tiers')
      .select('max_startups, max_mentors, display_name')
      .eq('tier_name', tierKey)
      .maybeSingle();

    const orgCol = resource === 'startups' ? org?.max_startups_allowed : org?.max_mentors_allowed;
    const tierCol = resource === 'startups' ? tier?.max_startups : tier?.max_mentors;
    const rawLimit = tierCol !== undefined ? tierCol : orgCol;
    const limit = typeof rawLimit === 'number' && rawLimit > 0 && rawLimit < 9999 ? rawLimit : null;

    if (limit === null) {
      return { allowed: true, limit: null, current: 0 };
    }

    const table = resource === 'startups' ? 'startups' : 'mentors';
    const { count } = await supabaseAdmin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', orgId)
      .is('deleted_at', null);

    const current = count ?? 0;
    if (current >= limit) {
      const planLabel = tier?.display_name || tierKey;
      return {
        allowed: false,
        limit,
        current,
        errorResponse: NextResponse.json(
          {
            success: false,
            code: 'QUOTA_EXCEEDED',
            error: `Plan limit reached (${current}/${limit} ${resource} on ${planLabel}). Please upgrade your plan to add more.`,
          },
          { status: 403 }
        ),
      };
    }

    return { allowed: true, limit, current };
  } catch {
    return { allowed: true, limit: null, current: 0 };
  }
}

export async function hasOrgFeature(
  orgId: string,
  flag: 'csv_export' | 'mentorship' | 'ai_features' | 'api_access' | 'reports' | 'evaluations'
): Promise<{ allowed: boolean; errorResponse?: NextResponse }> {
  try {
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('subscription_tier')
      .eq('id', orgId)
      .maybeSingle();

    const tierKey = String(org?.subscription_tier || 'free').toLowerCase().trim();
    const { data: tier } = await supabaseAdmin
      .from('pricing_tiers')
      .select('display_name, features')
      .eq('tier_name', tierKey)
      .maybeSingle();

    const features =
      tier?.features && typeof tier.features === 'object' && !Array.isArray(tier.features)
        ? (tier.features as Record<string, any>)
        : null;

    if (!features || features[flag] !== false) {
      return { allowed: true };
    }

    const planLabel = tier?.display_name || tierKey;
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          success: false,
          code: 'FEATURE_LOCKED',
          error: `Feature "${flag}" is not included in your ${planLabel} plan. Please upgrade to unlock it.`,
        },
        { status: 403 }
      ),
    };
  } catch {
    return { allowed: true };
  }
}

export const createTierSchema = z.object({
  tier_name: z.string().trim().min(1).max(50).optional(),
  display_name: z.string().trim().min(1, 'Tier name is required').max(100),
  monthly_price: z.number().finite().min(0).optional(),
  actual_price: z.number().finite().min(0).optional(),
  discount_percent: z.number().finite().min(0).max(100).optional(),
  annual_price: z.number().finite().min(0).nullable().optional(),
  currency: z.string().trim().min(3).max(3).optional(),
  max_startups: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_mentors: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_users: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().optional(),
  status: tierStatusSchema.optional(),
  display_order: z.number().int().optional(),
  features: featureFlagsSchema.optional(),
});

export function parseQuota(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? Math.trunc(val) : null;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed || trimmed === 'unlimited' || trimmed === '∞') return null;
  const n = Number(trimmed.replace(/[^0-9]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

export function slugifyTierName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || `tier_${Date.now()}`
  );
}
