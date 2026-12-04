import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const policyId = body.policy_id;
    if (!policyId) {
      return NextResponse.json({ error: 'policy_id is required' }, { status: 400 });
    }

    const { data: policy, error: polErr } = await supabaseAdmin
      .from('legal_documents')
      .select('id, incubator_id, type, status, reg_number')
      .eq('id', policyId)
      .eq('type', 'policy')
      .eq('status', 'Published')
      .maybeSingle();

    if (polErr || !policy) {
      return NextResponse.json({ error: 'Published policy not found' }, { status: 404 });
    }

    const version = policy.reg_number || 'v1.0';
    const nowIso = new Date().toISOString();

    const { data: existing } = await supabaseAdmin
      .from('policy_acceptances')
      .select('id, accepted_at')
      .eq('policy_id', policy.id)
      .eq('user_id', user.id)
      .eq('version', version)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({
        success: true,
        accepted: true,
        accepted_at: existing.accepted_at,
      });
    }

    const { error: insErr } = await supabaseAdmin
      .from('policy_acceptances')
      .insert({
        policy_id: policy.id,
        user_id: user.id,
        version,
        accepted_at: nowIso,
      });

    if (insErr) {
      if (insErr.code === '23505') {
        const { error: updErr } = await supabaseAdmin
          .from('policy_acceptances')
          .update({ version, accepted_at: nowIso })
          .eq('policy_id', policy.id)
          .eq('user_id', user.id);

        if (!updErr) {
          return NextResponse.json({
            success: true,
            accepted: true,
            accepted_at: nowIso,
          });
        }
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      accepted: true,
      accepted_at: nowIso,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal server error' }, { status: 500 });
  }
}
