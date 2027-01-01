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

export const featureFlagsSchema = z.object({
  csv_export: z.boolean().optional(),
  mentorship: z.boolean().optional(),
  ai_features: z.boolean().optional(),
  api_access: z.boolean().optional(),
});

export const createTierSchema = z.object({
  tier_name: z.string().trim().min(1).max(50).optional(),
  display_name: z.string().trim().min(1, 'Tier name is required').max(100),
  monthly_price: z.number().finite().min(0),
  annual_price: z.number().finite().min(0).nullable().optional(),
  currency: z.string().trim().min(3).max(3).optional(),
  max_startups: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_mentors: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  max_users: z.union([z.number().int().min(0), z.string(), z.null()]).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().optional(),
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
