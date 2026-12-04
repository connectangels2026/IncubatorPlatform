import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { StartupService } from '@/backend/services/startupService';
import { CompetitiveAnalysisService } from '@/backend/services/competitiveAnalysisService';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function resolveAuthorizedStartup(id: string, user: any) {
  const startup = await StartupService.getStartup(id, user);
  if (!startup) {
    return { startup: null, error: NextResponse.json({ error: 'Startup not found' }, { status: 404 }) };
  }

  const role = (user?.role || '').toLowerCase();
  const isSuperAdmin = role === 'super-admin' || role === 'super_admin';
  const isStaff =
    isSuperAdmin ||
    role.includes('admin') ||
    role.includes('incubator') ||
    role.includes('staff') ||
    Boolean(user?.organization_id);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const isOwner =
    Boolean(startup.founder_id && startup.founder_id === user?.id) ||
    Boolean(startup.founder_email && startup.founder_email.trim().toLowerCase() === userEmail) ||
    Boolean(startup.email && startup.email.trim().toLowerCase() === userEmail);

  if (isSuperAdmin || isOwner) {
    return { startup, isOwner, isStaff, error: null };
  }

  if (isStaff) {
    if (!user?.organization_id || !startup.organization_id || startup.organization_id === user.organization_id) {
      return { startup, isOwner, isStaff, error: null };
    }
    // Check co-incubation access
    const { data: coinc } = await supabaseAdmin
      .from('co_incubations')
      .select('id')
      .eq('startup_id', startup.id)
      .eq('co_incubator_id', user.organization_id)
      .eq('status', 'active')
      .maybeSingle();
    if (coinc) {
      return { startup, isOwner, isStaff, error: null };
    }
  }

  return {
    startup: null,
    error: NextResponse.json({ error: 'Forbidden: You do not have access to this startup' }, { status: 403 }),
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse || !user) {
      return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { startup, error } = await resolveAuthorizedStartup(id, user);
    if (error || !startup) return error!;

    const analysis = await CompetitiveAnalysisService.getStoredAnalysis(startup.id);

    return NextResponse.json({
      success: true,
      has_analysis: Boolean(analysis),
      data: analysis,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch competitive analysis' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse || !user) {
      return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { startup, error } = await resolveAuthorizedStartup(id, user);
    if (error || !startup) return error!;

    const { report, alreadyExisted, storage } = await CompetitiveAnalysisService.generateAndSave(
      startup,
      user.id
    );

    return NextResponse.json({
      success: true,
      already_exists: alreadyExisted,
      storage,
      data: report,
    });
  } catch (err: any) {
    const msg = err?.message || 'Failed to run competitive analysis';
    const status = msg.includes('GROQ_API_KEY') ? 400 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
