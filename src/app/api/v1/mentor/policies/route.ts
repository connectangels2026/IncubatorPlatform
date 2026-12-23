import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { NotificationService } from '@/backend/services/notificationService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const { data: mentor } = await supabaseAdmin
      .from('mentors')
      .select('id, organization_id')
      .eq('user_id', user!.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!mentor) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { data, error } = await supabaseAdmin
      .from('mentor_policy_acceptances')
      .select(
        `id, policy_id, version, mentor_id, organization_id, status, signature_name, rejection_reason, responded_at, created_at, updated_at`
      )
      .eq('mentor_id', mentor.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data || [];
    const policyIds = Array.from(new Set(rows.map((r: any) => r.policy_id).filter(Boolean)));
    let policyMap = new Map<string, any>();

    if (policyIds.length > 0) {
      const { data: policies } = await supabaseAdmin
        .from('policies')
        .select('id, title, category, body, version, created_at, organization_id')
        .in('id', policyIds);

      for (const p of policies || []) {
        policyMap.set(p.id, p);
      }
    }

    const orgIds = Array.from(new Set(rows.map((r: any) => r.organization_id).filter(Boolean)));
    let orgMap = new Map<string, string>();
    if (orgIds.length > 0) {
      const { data: orgs } = await supabaseAdmin
        .from('organizations')
        .select('id, name')
        .in('id', orgIds);
      for (const o of orgs || []) {
        orgMap.set(o.id, o.name);
      }
    }

    const enriched = rows.map((r: any) => {
      const p = policyMap.get(r.policy_id) || {};
      const bodyText = String(p.body || '');
      const desc = bodyText.replace(/\s+/g, ' ').trim().slice(0, 140) || 'Incubator policy document.';
      return {
        id: r.id,
        policy_id: r.policy_id,
        title: p.title || 'Policy',
        category: p.category || 'Governance',
        version: `v${r.version || p.version || 1}.0`,
        publishedBy: orgMap.get(r.organization_id) || 'Incubator',
        publishedDate: String(p.created_at || r.created_at || '').slice(0, 10),
        status: r.status,
        description: desc,
        body: bodyText || 'Policy text unavailable.',
        signedName: r.signature_name || undefined,
        rejectionReason: r.rejection_reason || undefined,
        respondedDate: r.responded_at ? String(r.responded_at).slice(0, 10) : undefined,
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load policies' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await verifyAuth(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const { acceptance_id, action, signature_name, reason } = body;

    if (!acceptance_id || !['accept', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'acceptance_id and action (accept|reject) are required.' },
        { status: 400 }
      );
    }

    if (action === 'accept' && !String(signature_name || '').trim()) {
      return NextResponse.json(
        { error: 'Typed full name is required to accept this policy.' },
        { status: 400 }
      );
    }

    if (action === 'reject' && !String(reason || '').trim()) {
      return NextResponse.json(
        { error: 'Rejection reason is required.' },
        { status: 400 }
      );
    }

    const { data: mentor } = await supabaseAdmin
      .from('mentors')
      .select('id, organization_id, email')
      .eq('user_id', user!.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!mentor) {
      return NextResponse.json({ error: 'Mentor profile not found.' }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const updatePayload =
      action === 'accept'
        ? {
            status: 'accepted',
            signature_name: String(signature_name).trim(),
            rejection_reason: null,
            responded_at: nowIso,
            updated_at: nowIso,
          }
        : {
            status: 'rejected',
            rejection_reason: String(reason).trim(),
            signature_name: null,
            responded_at: nowIso,
            updated_at: nowIso,
          };

    // Enforce one-time decision server-side: only update while status = 'pending'
    const { data: updated, error } = await supabaseAdmin
      .from('mentor_policy_acceptances')
      .update(updatePayload)
      .eq('id', acceptance_id)
      .eq('mentor_id', mentor.id)
      .eq('status', 'pending')
      .select('id, policy_id, organization_id, status, signature_name, rejection_reason, responded_at')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!updated) {
      return NextResponse.json(
        { error: 'Decision already submitted. This policy can no longer be changed.' },
        { status: 409 }
      );
    }

    // Best-effort notify incubator admins
    try {
      const { data: admins } = await supabaseAdmin
        .from('users')
        .select('id, full_name')
        .eq('organization_id', updated.organization_id)
        .in('role', ['admin', 'incubator_admin', 'incubator'])
        .limit(5);

      const { data: pol } = await supabaseAdmin
        .from('policies')
        .select('title')
        .eq('id', updated.policy_id)
        .maybeSingle();

      const polTitle = pol?.title || 'Policy';
      const actor = String(signature_name || user?.email || mentor.email || 'A mentor');
      for (const adm of admins || []) {
        await NotificationService.createNotification({
          organization_id: updated.organization_id,
          recipient_id: adm.id,
          recipient_name: adm.full_name || 'Admin',
          type: 'mentor_policy_decision',
          title: `Policy ${updated.status}: ${polTitle}`,
          message:
            updated.status === 'accepted'
              ? `${actor} accepted "${polTitle}".`
              : `${actor} rejected "${polTitle}". Reason: ${updated.rejection_reason}`,
          link: '/incubator/legal',
        } as any);
      }
    } catch {}

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to submit decision' }, { status: 500 });
  }
}
