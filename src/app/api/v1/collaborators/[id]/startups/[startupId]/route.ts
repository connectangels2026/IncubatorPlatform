import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { CollaboratorService, requireIncubatorOrg } from '@/modules/collaborators/services';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; startupId: string }> }
) {
  try {
    const { id, startupId } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const matched = await CollaboratorService.matchToStartup(id, orgId!, startupId);
    if (!matched) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({
      success: true,
      message: 'Startup linked to collaborator',
      data: matched,
    });
  } catch (err: any) {
    if (err?.status) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; startupId: string }> }
) {
  try {
    const { id, startupId } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const updated = await CollaboratorService.unmatchStartup(id, orgId!, startupId);
    if (!updated) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({
      success: true,
      message: 'Startup unlinked from collaborator',
      data: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
