import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/backend/middleware/auth';
import { handleApiError } from '@/backend/middleware/errorHandler';
import {
  CollaboratorService,
  CollaboratorType,
  getLoginUrl,
  requireIncubatorOrg,
} from '@/modules/collaborators/services';

export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set<CollaboratorType>(['Investor', 'Partner', 'Corporate', 'Academic']);

export async function GET(req: NextRequest) {
  try {
    const scope = req.nextUrl.searchParams.get('scope');
    if (scope === 'investor') {
      const { user, errorResponse: authError } = await verifyAuth(req);
      if (authError) return authError;
      if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      const result = await CollaboratorService.getInvestorLinksForUser(user.id);
      return NextResponse.json({ success: true, data: result.collaborators });
    }

    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const [list, startups] = await Promise.all([
      CollaboratorService.getAll(orgId!),
      CollaboratorService.getOrgStartups(orgId!),
    ]);

    return NextResponse.json({
      success: true,
      organization_id: orgId,
      total: list.length,
      data: list,
      startups,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { orgId, errorResponse } = await requireIncubatorOrg(req);
    if (errorResponse) return errorResponse;

    const body = await req.json();
    const name = String(body?.name || '').trim();
    const type: CollaboratorType = VALID_TYPES.has(body?.type) ? body.type : 'Partner';
    const email = String(body?.email || '').trim().toLowerCase();
    const contactName = String(body?.contact_name || '').trim();
    const phone = String(body?.phone || '').trim();

    if (!name) {
      return NextResponse.json({ error: 'Organization name is required' }, { status: 400 });
    }

    if (type === 'Investor') {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: 'A valid email address is required for Investor collaborators' },
          { status: 400 }
        );
      }
    }

    const created = await CollaboratorService.create({
      organization_id: orgId!,
      name,
      type,
      contact_name: contactName,
      email,
      phone: phone || undefined,
    });

    if (type === 'Investor') {
      const provisioned = await CollaboratorService.provisionInvestorForCollaborator({
        collaborator: created,
        email,
        fullName: contactName || name,
        orgName: name,
        phone: phone || null,
        orgId: orgId!,
      });

      const loginUrl = getLoginUrl(req);
      return NextResponse.json(
        {
          success: true,
          data: provisioned.collaborator,
          existing_account: provisioned.existingUser,
          credentials: provisioned.existingUser
            ? null
            : {
                login_url: loginUrl,
                email: provisioned.email,
                password: provisioned.tempPassword,
              },
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
