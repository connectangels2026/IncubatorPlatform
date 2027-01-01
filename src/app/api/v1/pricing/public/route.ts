import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    let result: any = await supabaseAdmin
      .from('pricing_tiers')
      .select(
        'id, tier_name, display_name, monthly_price, actual_price, discount_percent, annual_price, currency, max_startups, max_mentors, max_users, description, features, display_order, status, is_active'
      )
      .eq('is_active', true)
      .eq('status', 'published')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    // Graceful fallback before optional lifecycle migration is run
    if (result.error && /actual_price|discount_percent|status/.test(String(result.error.message || ''))) {
      result = await supabaseAdmin
        .from('pricing_tiers')
        .select(
          'id, tier_name, display_name, monthly_price, annual_price, currency, max_startups, max_mentors, max_users, description, features, display_order, is_active'
        )
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true });
    }

    if (result.error) {
      return NextResponse.json({ success: false, error: result.error.message }, { status: 500 });
    }

    const publicRows = (result.data || []).map((row: any) => ({
      id: row.id,
      tier_name: row.tier_name,
      display_name: row.display_name,
      monthly_price: Number(row.monthly_price ?? 0),
      actual_price: Number(row.actual_price ?? row.monthly_price ?? 0),
      discount_percent: Number(row.discount_percent ?? 0),
      annual_price: row.annual_price === null || row.annual_price === undefined ? null : Number(row.annual_price),
      currency: row.currency || 'INR',
      max_startups: row.max_startups,
      max_mentors: row.max_mentors,
      max_users: row.max_users,
      description: row.description,
      features: row.features || {},
      display_order: row.display_order,
    }));

    return NextResponse.json(
      { success: true, data: publicRows },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load plans' },
      { status: 500 }
    );
  }
}
