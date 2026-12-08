import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { CoIncubationService } from '@/modules/co_incubations/services';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;
    const { orgId, errorResponse: tenantError } = requireOrg(req);
    if (tenantError) return tenantError;

    const body = await req.json();
    const targetStatus = body.status?.toLowerCase();

    if (!targetStatus) {
      return NextResponse.json({ error: 'Validation Error: status is required' }, { status: 400 });
    }

    const effectiveUser = { ...user!, organization_id: user?.organization_id || orgId || undefined };

    let updated: any;
    if (targetStatus === 'active' || targetStatus === 'pending_partner') {
      updated = await CoIncubationService.decideCoIncubation(id, 'accept', effectiveUser);
    } else if (targetStatus === 'rejected') {
      const reason = body.reject_reason || body.reason;
      if (!reason || !reason.trim()) {
        return NextResponse.json({ error: 'Validation Error: reject_reason is required when rejecting a co-incubation request' }, { status: 400 });
      }
      updated = await CoIncubationService.decideCoIncubation(id, 'reject', effectiveUser, reason);
    } else if (targetStatus === 'ended') {
      updated = await CoIncubationService.endCoIncubation(id, effectiveUser, body.reason);
    } else {
      return NextResponse.json({ error: `Invalid status transition: '${targetStatus}'` }, { status: 400 });
    }

    const finalStatus = updated?.status || targetStatus;
    if (finalStatus === 'active' || finalStatus === 'rejected' || finalStatus === 'ended') {
      await supabaseAdmin.from('mous').update({ status: finalStatus }).eq('collab_id', id);
    }

    if (finalStatus === 'active' || finalStatus === 'ended') {
      try {
        const { data: collab } = await supabaseAdmin
          .from('co_incubations')
          .select('startup_id, co_incubator_id')
          .eq('id', id)
          .maybeSingle();

        if (collab?.startup_id) {
          const { data: st } = await supabaseAdmin
            .from('startups')
            .select('founder_id, organization_id')
            .eq('id', collab.startup_id)
            .maybeSingle();

          if (st?.founder_id && st?.organization_id) {
            await supabaseAdmin.from('notifications').insert({
              organization_id: st.organization_id,
              recipient_id: st.founder_id,
              title: finalStatus === 'active' ? 'Co-incubation accepted' : 'Co-incubation ended',
              message:
                finalStatus === 'active'
                  ? 'Your startup co-incubation partnership has been accepted and is now active.'
                  : 'A co-incubation partnership for your startup has ended.',
              notification_type: 'co_incubation_status',
              related_entity_type: 'co_incubation',
              related_entity_id: id,
              is_read: false,
            });
          }
        }
      } catch {
        // Non-blocking notification
      }
    }

    return NextResponse.json({
      success: true,
      message: `Co-incubation status updated to ${updated.status}`,
      data: updated,
    });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 400;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
