import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/backend/middleware/errorHandler';
import { CollaboratorService, requireIncubatorOrg } from '@/modules/collaborators/services';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const existing = await CollaboratorService.getById(id, orgId!);
    if (!existing) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    let fileMeta: { path: string; name: string } | undefined;
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      if (file instanceof File && file.size > 0) {
        fileMeta = await CollaboratorService.uploadMouFile(id, orgId!, file);
      }
    }

    const signed = await CollaboratorService.signMOU(id, orgId!, fileMeta);
    if (!signed) return NextResponse.json({ error: 'Collaborator not found' }, { status: 404 });

    return NextResponse.json({
      success: true,
      message: 'MoU signed successfully',
      data: signed,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
