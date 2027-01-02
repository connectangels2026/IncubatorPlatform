import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/backend/middleware/errorHandler';
import {
  CollaboratorService,
  getLoginUrl,
  requireIncubatorOrg,
} from '@/modules/collaborators/services';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const collab = await CollaboratorService.getById(id, orgId!);
    if (!collab) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({ success: true, data: collab });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const safeUpdate: Record<string, any> = {};
    if (body?.name !== undefined) safeUpdate.name = String(body.name);
    if (body?.type !== undefined) safeUpdate.type = body.type;
    if (body?.contact_name !== undefined) safeUpdate.contact_name = String(body.contact_name);
    if (body?.email !== undefined) safeUpdate.email = String(body.email);
    if (body?.phone !== undefined) safeUpdate.phone = body.phone ? String(body.phone) : null;
    if (body?.profile && typeof body.profile === 'object' && !Array.isArray(body.profile)) {
      safeUpdate.profile = {
        ...(body.profile.website !== undefined ? { website: String(body.profile.website).trim() } : {}),
        ...(body.profile.address !== undefined ? { address: String(body.profile.address).trim() } : {}),
        ...(body.profile.about !== undefined ? { about: String(body.profile.about).trim() } : {}),
        ...(Array.isArray(body.profile.sectors)
          ? { sectors: body.profile.sectors.map((s: any) => String(s).trim()).filter(Boolean) }
          : {}),
        ...(body.profile.ticket_size !== undefined
          ? { ticket_size: String(body.profile.ticket_size).trim() }
          : {}),
      };
    }
    const updated = await CollaboratorService.update(id, orgId!, safeUpdate);
    if (!updated) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const body = await req.json().catch(() => ({}));
    if (body?.action === 'reset_password') {
      const reset = await CollaboratorService.resetInvestorPassword(id, orgId!);
      return NextResponse.json({
        success: true,
        credentials: {
          login_url: getLoginUrl(req),
          email: reset.email,
          password: reset.tempPassword,
        },
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err: any) {
    if (err?.status) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const deleted = await CollaboratorService.delete(id, orgId!);
    if (!deleted) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
