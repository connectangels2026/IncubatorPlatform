import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

let redisClient: Redis | null = null;
if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  redisClient = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
}

const cacheKeys = (investorId: string) => ({
  invites: `investor_deals:${investorId}:invites`,
  portfolio: `investor_deals:${investorId}:portfolio`,
});

async function safeRedis<T>(fn: () => Promise<T>, timeoutMs = 800): Promise<T | null> {
  if (!redisClient) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const res = await Promise.race([
      fn(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    return res as T | null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const sp = req.nextUrl.searchParams;
    const investorId = sp.get('investor_id') || '';
    const startupId = sp.get('startup_id') || '';
    const scope = sp.get('scope') === 'portfolio' ? 'portfolio' : 'invites';

    if (!investorId) {
      return NextResponse.json({ success: false, error: 'investor_id is required' }, { status: 400 });
    }

    const { data: owner } = await supabaseAdmin
      .from('investor_profiles')
      .select('id, user_id')
      .eq('id', investorId)
      .maybeSingle();

    if (!owner || owner.user_id !== user?.id) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    if (startupId) {
      const { data: deal } = await supabaseAdmin
        .from('deals')
        .select('id, status, shared_sections')
        .eq('investor_id', investorId)
        .eq('startup_id', startupId)
        .in('status', [
          'invited',
          'viewing',
          'accepted',
          'in_talks',
          'term_sheet',
          'closed',
          'closed_confirmed',
        ])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!deal) {
        return NextResponse.json(
          { success: false, error: 'No active introduction found for this startup' },
          { status: 403 }
        );
      }

      const { data: startup, error: startupErr } = await supabaseAdmin
        .from('startups')
        .select('*, organization:organizations(name)')
        .eq('id', startupId)
        .maybeSingle();

      if (startupErr || !startup) {
        return NextResponse.json(
          { success: false, error: startupErr?.message || 'Startup not found' },
          { status: 404 }
        );
      }

      const allowed = new Set(
        (Array.isArray(deal.shared_sections) ? deal.shared_sections : []).map((s: string) =>
          String(s).toLowerCase().trim()
        )
      );

      const SECTION_FIELDS: Record<string, string[]> = {
        overview: [
          'description',
          'problem_statement',
          'solution_description',
          'website_url',
          'website',
          'city',
          'country',
          'founded_year',
          'milestones',
          'kpis',
        ],
        team: [
          'founders',
          'team_members',
          'team_size',
          'founder_name',
          'founder_email',
          'co_founders',
          'mentors',
        ],
        funding: [
          'funding_stage',
          'funding_raised',
          'funding_goal',
          'valuation',
          'revenue',
          'burn_rate',
          'runway_months',
          'investors',
        ],
        business: [
          'business_model',
          'target_market',
          'traction',
          'competitors',
          'revenue_model',
          'customers_count',
          'mrr',
          'arr',
        ],
        documents: ['pitch_deck_url', 'documents', 'deck_url', 'video_url', 'financials_url'],
      };

      const filtered: Record<string, any> = {
        id: startup.id,
        startup_name: startup.startup_name,
        name: startup.name,
        cohort: startup.cohort,
        batch: startup.batch,
        tagline: startup.tagline,
        stage: startup.stage,
        stage_progress: startup.stage_progress,
        track: startup.track,
        sector: startup.sector,
        logo_url: startup.logo_url,
        logo_color: startup.logo_color,
        initials: startup.initials,
        organization: startup.organization,
      };

      for (const [sec, fields] of Object.entries(SECTION_FIELDS)) {
        if (!allowed.has(sec)) continue;
        for (const f of fields) {
          if (f in startup) filtered[f] = startup[f];
        }
      }

      return NextResponse.json({
        success: true,
        data: filtered,
        shared_sections: deal.shared_sections || [],
      });
    }

    const key = cacheKeys(investorId)[scope];
    const cached = await safeRedis(() => redisClient!.get<any[]>(key));
    if (Array.isArray(cached)) {
      return NextResponse.json({ success: true, data: cached, cached: true });
    }

    let query: any;
    if (scope === 'portfolio') {
      query = supabaseAdmin
        .from('deals')
        .select(
          'id, startup_id, amount, invested_amount, equity_percent, closed_at, agreement_url, shared_sections, updated_at, status, startups(*)'
        )
        .eq('investor_id', investorId)
        .eq('status', 'closed_confirmed')
        .order('closed_at', { ascending: false, nullsFirst: false });
    } else {
      query = supabaseAdmin
        .from('deals')
        .select('*, startups(*), organizations(name, auth_user_id)')
        .eq('investor_id', investorId)
        .in('status', [
          'invited',
          'viewing',
          'accepted',
          'in_talks',
          'term_sheet',
          'closed',
          'rejected',
          'expired',
        ])
        .order('created_at', { ascending: false });
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const rows = data || [];
    await safeRedis(() => redisClient!.set(key, rows, { ex: 60 }));

    return NextResponse.json({ success: true, data: rows, cached: false });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load deals' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const investorId = req.nextUrl.searchParams.get('investor_id') || '';
    if (!investorId) {
      return NextResponse.json({ success: true });
    }
    const keys = cacheKeys(investorId);
    await safeRedis(() => redisClient!.del(keys.invites, keys.portfolio));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: true });
  }
}
