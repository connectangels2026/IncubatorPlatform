import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { CollaboratorService, requireIncubatorOrg } from '@/modules/collaborators/services';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const startups = await CollaboratorService.getMatchedStartups(id, orgId!);
    return NextResponse.json({ success: true, collaborator_id: id, matched_startups: startups });
  } catch (err) {
    return handleApiError(err);
  }
}
