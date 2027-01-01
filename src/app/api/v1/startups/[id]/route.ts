import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { requireOrg } from '@/backend/middleware/tenant';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { StartupService as UnifiedStartupService } from '@/backend/services/startupService';
import { StartupService } from '@/modules/startups/services';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { orgId } = requireOrg(req);

    const startup = await UnifiedStartupService.getStartup(id, user);
    if (!startup) {
      return NextResponse.json({ error: 'Startup not found' }, { status: 404 });
    }

    // Ownership & Tenant check
    const role = user?.role?.toLowerCase() || '';
    const isSuperAdmin =
      role === 'super-admin' ||
      role === 'super_admin' ||
      (await isSuperAdminEmail(user?.email));
    const isStaff =
      isSuperAdmin ||
      role.includes('admin') ||
      role.includes('incubator') ||
      role.includes('staff') ||
      Boolean(user?.organization_id);

    const isOwner =
      Boolean(startup.founder_id && startup.founder_id === user?.id) ||
      Boolean((startup as any).founder_email && (startup as any).founder_email.toLowerCase() === user?.email?.toLowerCase()) ||
      Boolean(startup.email && startup.email.toLowerCase() === user?.email?.toLowerCase());

    const effectiveOrgId = orgId || user?.organization_id;

    if (!isSuperAdmin && !isOwner) {
      if (isStaff && effectiveOrgId && startup.organization_id && startup.organization_id !== effectiveOrgId) {
        return NextResponse.json({ error: 'Forbidden: Startup does not belong to this organization' }, { status: 403 });
      }

      if (!isStaff) {
        return NextResponse.json({ error: 'Forbidden: Founders can only view their own startup' }, { status: 403 });
      }
    }

    // Query organization_activity_log for startup-related logs
    let activityLogs: any[] = [];
    try {
      const { data: logs } = await supabaseAdmin
        .from('organization_activity_log')
        .select('*')
        .eq('organization_id', startup.organization_id || orgId)
        .order('created_at', { ascending: false })
        .limit(30);

      if (logs) {
        activityLogs = logs.filter((l: any) =>
          l.metadata?.startup_id === id ||
          (l.description && (startup.startup_name || startup.name) && l.description.toLowerCase().includes((startup.startup_name || startup.name).toLowerCase()))
        );
      }
    } catch {
      // Activity log query error ignored gracefully
    }

    return NextResponse.json({
      success: true,
      data: {
        ...startup,
        activity_logs: activityLogs,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { orgId } = requireOrg(req);
    const startup = await UnifiedStartupService.getStartup(id, user);
    if (!startup) {
      return NextResponse.json({ error: 'Startup not found' }, { status: 404 });
    }

    const role = user?.role?.toLowerCase() || '';
    const isSuperAdmin = role === 'super-admin' || role === 'super_admin';
    const isStaff =
      isSuperAdmin ||
      role.includes('admin') ||
      role.includes('incubator') ||
      role.includes('staff') ||
      Boolean(user?.organization_id);

    const isOwner =
      Boolean(startup.founder_id && startup.founder_id === user?.id) ||
      Boolean(((startup as any).founder_email && (startup as any).founder_email.toLowerCase() === user?.email?.toLowerCase())) ||
      Boolean(startup.email && startup.email.toLowerCase() === user?.email?.toLowerCase());

    const effectiveOrgId = orgId || user?.organization_id || startup.organization_id;

    if (!isSuperAdmin && !isOwner) {
      if (!isStaff) {
        return NextResponse.json({ error: 'Forbidden: Founders can only update their own startup' }, { status: 403 });
      }
      if (!effectiveOrgId) {
        return NextResponse.json({ error: 'Organization ID is required for staff updates' }, { status: 400 });
      }
      if (startup.organization_id && effectiveOrgId && startup.organization_id !== effectiveOrgId) {
        return NextResponse.json({ error: 'Forbidden: Startup does not belong to your organization' }, { status: 403 });
      }
    }

    const body = await req.json();

    // Support "request_change" action for incubator staff
    if (body.action === 'request_change') {
      const changeNote = body.note || body.description || 'Change request submitted by incubator';
      const targetField = body.field || 'General';

      try {
        await supabaseAdmin.from('organization_activity_log').insert({
          organization_id: orgId!,
          action: 'startup_change_requested',
          description: `Change requested for ${startup.startup_name || startup.name}: [${targetField}] ${changeNote}`,
          triggered_by: user?.email || 'Incubator Staff',
          triggered_by_id: user?.id || null,
          metadata: {
            startup_id: id,
            startup_name: startup.startup_name || startup.name,
            field: targetField,
            note: changeNote,
          },
        });
      } catch (logErr) {
        console.warn('Failed to log change request:', logErr);
      }

      return NextResponse.json({
        success: true,
        message: 'Change request logged successfully',
        data: { id, action: 'request_change', note: changeNote, field: targetField },
      });
    }

    const userWithOrg = {
      ...user,
      organization_id: user?.organization_id || effectiveOrgId,
      role: isStaff && (!user?.role || !user.role.toLowerCase().includes('admin')) ? 'incubator' : user?.role,
    };
    const updated = await UnifiedStartupService.updateStartup(id, body, userWithOrg, startup);
    return NextResponse.json({ success: true, data: updated, startup: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return PUT(req, context);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, errorResponse: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { orgId, errorResponse: tenantError } = requireOrg(req);
    if (tenantError) return tenantError;

    const startup = await StartupService.getStartupById(id, orgId!);
    if (!startup) {
      return NextResponse.json({ error: 'Startup not found or already deleted' }, { status: 404 });
    }

    const role = user?.role?.toLowerCase() || '';
    const isStaff = role === 'admin' || role === 'super-admin' || role === 'super_admin' || role === 'incubator_admin' || role === 'incubator';
    if (!isStaff) {
      const isOwner = (startup.founder_id && startup.founder_id === user?.id) ||
        (startup.email && startup.email.toLowerCase() === user?.email?.toLowerCase());
      if (!isOwner) {
        return NextResponse.json({ error: 'Forbidden: Founders can only delete their own startup' }, { status: 403 });
      }
    }

    const deleted = await StartupService.softDeleteStartup(id, orgId!);
    if (!deleted) {
      return NextResponse.json({ error: 'Startup not found or already deleted' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Startup soft-deleted successfully' });
  } catch (error) {
    return handleApiError(error);
  }
}
