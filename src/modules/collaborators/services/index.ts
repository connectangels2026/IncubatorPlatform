import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';
import { verifyAuth } from '@/backend/middleware/auth';
import { isSuperAdminEmail } from '@/backend/lib/superadmin';

export type CollaboratorType = 'Investor' | 'Partner' | 'Corporate' | 'Academic';

export interface LinkedStartupSummary {
  id: string;
  name: string;
  founder_name?: string | null;
  sector?: string | null;
  stage?: string | null;
  status?: string | null;
  tagline?: string | null;
  website?: string | null;
  logo_url?: string | null;
  description?: string | null;
}

export interface CollaboratorProfile {
  website?: string;
  address?: string;
  about?: string;
  sectors?: string[];
  ticket_size?: string;
}

export interface Collaborator {
  id: string;
  organization_id: string;
  name: string;
  type: CollaboratorType;
  contact_name: string;
  email: string;
  phone?: string | null;
  status: 'Pending' | 'Active';
  mou_signed: boolean;
  mou_status: 'Pending' | 'Signed';
  mou_file_url?: string | null;
  mou_file_name?: string | null;
  mou_signed_url?: string | null;
  mou_signed_at?: string | null;
  profile: CollaboratorProfile;
  investor_profile_id?: string | null;
  auth_user_id?: string | null;
  matched_startups: string[];
  linked_startups?: LinkedStartupSummary[];
  created_at: string;
  updated_at: string;
}

const SHARED_STARTUP_FIELDS =
  'id, startup_name, founder_name, sector, stage, status, tagline, website, logo_url, description, organization_id';

const MOU_BUCKET = 'collaborator-mous';

const INCUBATOR_ROLES = new Set([
  'admin',
  'incubator_admin',
  'incubator',
  'super-admin',
  'super_admin',
]);

export function generateTempPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=';
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  const targetLen = Math.max(12, length);
  while (chars.length < targetLen) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function getLoginUrl(): string {
  const rawBase =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://incubationplatform.netlify.app';
  const base = /localhost|127\.0\.0\.1/i.test(rawBase)
    ? 'https://incubationplatform.netlify.app'
    : rawBase;
  return `${base.replace(/\/$/, '')}/login`;
}

export async function requireIncubatorOrg(req: NextRequest): Promise<{
  user: any;
  orgId: string | null;
  errorResponse: NextResponse | null;
}> {
  const { user, errorResponse } = await verifyAuth(req);
  if (errorResponse) return { user: null, orgId: null, errorResponse };

  const role = String(user?.role || '').toLowerCase();
  const isSA = (await isSuperAdminEmail(user?.email)) || role === 'super-admin' || role === 'super_admin';

  if (!isSA && !INCUBATOR_ROLES.has(role)) {
    return {
      user: null,
      orgId: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Forbidden: Incubator admin access required' },
        { status: 403 }
      ),
    };
  }

  const headerOrgId = req.headers.get('x-org-id')?.trim() || null;
  const userOrgId = user?.organization_id || null;

  if (!isSA) {
    if (!userOrgId) {
      return {
        user: null,
        orgId: null,
        errorResponse: NextResponse.json(
          { success: false, error: 'Forbidden: No incubator organization assigned to your account' },
          { status: 403 }
        ),
      };
    }
    if (headerOrgId && headerOrgId !== userOrgId) {
      return {
        user: null,
        orgId: null,
        errorResponse: NextResponse.json(
          { success: false, error: 'Forbidden: Cannot access another incubator organization' },
          { status: 403 }
        ),
      };
    }
    return { user, orgId: userOrgId, errorResponse: null };
  }

  const resolvedOrgId = headerOrgId || userOrgId;
  if (!resolvedOrgId) {
    return {
      user: null,
      orgId: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Organization ID is required' },
        { status: 400 }
      ),
    };
  }

  return { user, orgId: resolvedOrgId, errorResponse: null };
}

function mapStartupSummary(row: any): LinkedStartupSummary {
  return {
    id: String(row.id),
    name: row.startup_name || row.name || 'Startup',
    founder_name: row.founder_name || null,
    sector: row.sector || null,
    stage: row.stage || null,
    status: row.status || null,
    tagline: row.tagline || null,
    website: row.website || null,
    logo_url: row.logo_url || null,
    description: row.description || null,
  };
}

async function signMouUrl(path?: string | null): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  // Short-lived signed URL (5 minutes) from private storage bucket
  const { data } = await supabaseAdmin.storage.from(MOU_BUCKET).createSignedUrl(path, 300);
  return data?.signedUrl || null;
}

async function hydrateCollaborators(rows: any[]): Promise<Collaborator[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const { data: links } = await supabaseAdmin
    .from('collaborator_startups')
    .select(`collaborator_id, startup_id, startup:startups (${SHARED_STARTUP_FIELDS})`)
    .in('collaborator_id', ids);

  const byCollab = new Map<string, { ids: string[]; items: LinkedStartupSummary[] }>();
  for (const link of links || []) {
    const cid = String(link.collaborator_id);
    const entry = byCollab.get(cid) || { ids: [], items: [] };
    entry.ids.push(String(link.startup_id));
    const st = Array.isArray(link.startup) ? link.startup[0] : link.startup;
    if (st?.id) entry.items.push(mapStartupSummary(st));
    byCollab.set(cid, entry);
  }

  return Promise.all(
    rows.map(async (r) => {
      const linkData = byCollab.get(String(r.id)) || { ids: [], items: [] };
      const hasMouFile = Boolean(r.mou_file_url || r.mou_file_name);
      const mouSigned = hasMouFile || Boolean(r.mou_signed) || String(r.mou_status || '').toLowerCase() === 'signed';
      const status: 'Pending' | 'Active' =
        mouSigned || String(r.status || '').toLowerCase() === 'active' ? 'Active' : 'Pending';
      const rawProfile =
        r.profile && typeof r.profile === 'object' && !Array.isArray(r.profile) ? r.profile : {};
      return {
        id: String(r.id),
        organization_id: String(r.organization_id),
        name: r.name,
        type: r.type,
        contact_name: r.contact_name || '',
        email: r.email || '',
        phone: r.phone || null,
        status,
        mou_signed: mouSigned,
        mou_status: mouSigned ? 'Signed' : 'Pending',
        mou_file_url: r.mou_file_url || null,
        mou_file_name: r.mou_file_name || null,
        mou_signed_url: await signMouUrl(r.mou_file_url),
        mou_signed_at: r.mou_signed_at || null,
        profile: rawProfile as CollaboratorProfile,
        investor_profile_id: r.investor_profile_id || null,
        auth_user_id: r.auth_user_id || null,
        matched_startups: linkData.ids,
        linked_startups: linkData.items,
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    })
  );
}

export class CollaboratorService {
  static async getAll(orgId: string): Promise<Collaborator[]> {
    const { data, error } = await supabaseAdmin
      .from('collaborators')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return hydrateCollaborators(data || []);
  }

  static async getOrgStartups(orgId: string): Promise<LinkedStartupSummary[]> {
    // Match /incubator/startups (StartupService.getStartups) exact org filter — no deleted_at, stage, status, or limit filter.
    const PAGE_SIZE = 1000;
    const all: any[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabaseAdmin
        .from('startups')
        .select(SHARED_STARTUP_FIELDS)
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      const rows = data || [];
      all.push(...rows);
      if (rows.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    return all.map(mapStartupSummary);
  }

  static async getById(id: string, orgId: string): Promise<Collaborator | null> {
    const { data, error } = await supabaseAdmin
      .from('collaborators')
      .select('*')
      .eq('id', id)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const [hydrated] = await hydrateCollaborators([data]);
    return hydrated;
  }

  static async create(data: {
    organization_id: string;
    name: string;
    type: CollaboratorType;
    contact_name?: string;
    email?: string;
    phone?: string;
    profile?: CollaboratorProfile;
  }): Promise<Collaborator> {
    const nowIso = new Date().toISOString();
    const { data: created, error } = await supabaseAdmin
      .from('collaborators')
      .insert({
        organization_id: data.organization_id,
        name: data.name.trim(),
        type: data.type,
        contact_name: (data.contact_name || '').trim(),
        email: (data.email || '').trim().toLowerCase(),
        phone: data.phone?.trim() || null,
        status: 'Pending',
        mou_signed: false,
        mou_status: 'Pending',
        profile: data.profile || {},
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) throw error;
    const [hydrated] = await hydrateCollaborators([created]);
    return hydrated;
  }

  static async update(
    id: string,
    orgId: string,
    data: Partial<{
      name: string;
      type: CollaboratorType;
      contact_name: string;
      email: string;
      phone: string | null;
      profile: CollaboratorProfile;
    }>
  ): Promise<Collaborator | null> {
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) updates.name = data.name.trim();
    if (data.type !== undefined) updates.type = data.type;
    if (data.contact_name !== undefined) updates.contact_name = data.contact_name.trim();
    if (data.email !== undefined) updates.email = data.email.trim().toLowerCase();
    if (data.phone !== undefined) updates.phone = data.phone?.trim() || null;
    if (data.profile !== undefined && data.profile && typeof data.profile === 'object') {
      const { data: cur } = await supabaseAdmin
        .from('collaborators')
        .select('profile')
        .eq('id', id)
        .eq('organization_id', orgId)
        .maybeSingle();
      const prevProfile =
        cur?.profile && typeof cur.profile === 'object' && !Array.isArray(cur.profile)
          ? cur.profile
          : {};
      updates.profile = { ...prevProfile, ...data.profile };
    }

    const { data: updated, error } = await supabaseAdmin
      .from('collaborators')
      .update(updates)
      .eq('id', id)
      .eq('organization_id', orgId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (!updated) return null;
    const [hydrated] = await hydrateCollaborators([updated]);
    return hydrated;
  }

  static async delete(id: string, orgId: string): Promise<boolean> {
    const { data, error } = await supabaseAdmin
      .from('collaborators')
      .delete()
      .eq('id', id)
      .eq('organization_id', orgId)
      .select('id');
    if (error) throw error;
    return Boolean(data && data.length > 0);
  }

  static async uploadMouFile(
    id: string,
    orgId: string,
    file: File
  ): Promise<{ path: string; name: string }> {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${orgId}/${id}/${Date.now()}-${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error } = await supabaseAdmin.storage
      .from(MOU_BUCKET)
      .upload(path, bytes, {
        contentType: file.type || 'application/pdf',
        upsert: true,
      });
    if (error) throw error;
    return { path, name: file.name };
  }

  static async signMOU(
    id: string,
    orgId: string,
    fileMeta?: { path: string; name: string }
  ): Promise<Collaborator | null> {
    const nowIso = new Date().toISOString();
    const updates: Record<string, any> = {
      status: 'Active',
      mou_signed: true,
      mou_status: 'Signed',
      mou_signed_at: nowIso,
      updated_at: nowIso,
    };
    if (fileMeta) {
      updates.mou_file_url = fileMeta.path;
      updates.mou_file_name = fileMeta.name;
    }

    const { data: signed, error } = await supabaseAdmin
      .from('collaborators')
      .update(updates)
      .eq('id', id)
      .eq('organization_id', orgId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (!signed) return null;
    const [hydrated] = await hydrateCollaborators([signed]);
    return hydrated;
  }

  static async matchToStartup(
    id: string,
    orgId: string,
    startupId: string
  ): Promise<Collaborator | null> {
    const existing = await this.getById(id, orgId);
    if (!existing) return null;

    const { data: startup } = await supabaseAdmin
      .from('startups')
      .select('id')
      .eq('id', startupId)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (!startup) {
      const err: any = new Error('Startup not found in your incubator organization');
      err.status = 404;
      throw err;
    }

    const { error } = await supabaseAdmin
      .from('collaborator_startups')
      .upsert(
        {
          organization_id: orgId,
          collaborator_id: id,
          startup_id: startupId,
        },
        { onConflict: 'collaborator_id,startup_id' }
      );
    if (error) throw error;
    return this.getById(id, orgId);
  }

  static async unmatchStartup(
    id: string,
    orgId: string,
    startupId: string
  ): Promise<Collaborator | null> {
    const existing = await this.getById(id, orgId);
    if (!existing) return null;

    const { error } = await supabaseAdmin
      .from('collaborator_startups')
      .delete()
      .eq('collaborator_id', id)
      .eq('startup_id', startupId)
      .eq('organization_id', orgId);
    if (error) throw error;
    return this.getById(id, orgId);
  }

  static async getMatchedStartups(id: string, orgId: string): Promise<LinkedStartupSummary[]> {
    const c = await this.getById(id, orgId);
    return c?.linked_startups || [];
  }

  static async provisionInvestorForCollaborator(params: {
    collaborator: Collaborator;
    email: string;
    fullName: string;
    orgName: string;
    phone?: string | null;
    orgId: string;
  }): Promise<{
    existingUser: boolean;
    email: string;
    tempPassword?: string;
    investorProfileId: string;
    collaborator: Collaborator;
  }> {
    const cleanEmail = params.email.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    // Check if user already exists in public.users first (fast path)
    let authUserId: string | null = null;
    let existingUser = false;
    let tempPassword: string | undefined;

    const { data: existingDbUser } = await supabaseAdmin
      .from('users')
      .select('id, email')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (existingDbUser?.id) {
      authUserId = existingDbUser.id;
      existingUser = true;
    } else {
      tempPassword = generateTempPassword(14);
      const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          role: 'investor',
          full_name: params.fullName || params.orgName,
          organization_id: params.orgId,
          first_login_done: false,
        },
      });

      if (authErr) {
        const msg = String(authErr.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
          existingUser = true;
          tempPassword = undefined;
          const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          const found = listData?.users?.find(
            (u) => u.email?.toLowerCase() === cleanEmail
          );
          if (!found?.id) {
            throw new Error('Account with this email exists, but could not be resolved.');
          }
          authUserId = found.id;
        } else {
          throw authErr;
        }
      } else {
        authUserId = authCreated.user.id;
      }
    }

    if (!authUserId) {
      throw new Error('Could not resolve investor auth account');
    }

    // Only insert/force password reset flags for brand new accounts
    if (!existingUser) {
      await supabaseAdmin
        .from('users')
        .upsert(
          {
            id: authUserId,
            email: cleanEmail,
            full_name: params.fullName || params.orgName,
            first_name: (params.fullName || params.orgName).split(/\s+/)[0] || params.orgName,
            last_name: (params.fullName || params.orgName).split(/\s+/).slice(1).join(' ') || null,
            role: 'investor',
            organization_id: params.orgId,
            phone: params.phone || null,
            email_verified: true,
            first_login_done: false,
            must_change_password: true,
            updated_at: nowIso,
          },
          { onConflict: 'id' }
        );
    }

    // Ensure approved investor_profiles row linked to collaborator and incubator
    const { data: existingProfile } = await supabaseAdmin
      .from('investor_profiles')
      .select('id, status')
      .eq('user_id', authUserId)
      .maybeSingle();

    let investorProfileId: string;
    if (existingProfile?.id) {
      investorProfileId = existingProfile.id;
      await supabaseAdmin
        .from('investor_profiles')
        .update({
          organization_id: params.orgId,
          collaborator_id: params.collaborator.id,
          status: 'approved',
          updated_at: nowIso,
        })
        .eq('id', investorProfileId);
    } else {
      const { data: createdProfile, error: profErr } = await supabaseAdmin
        .from('investor_profiles')
        .insert({
          user_id: authUserId,
          organization_id: params.orgId,
          collaborator_id: params.collaborator.id,
          full_name: params.fullName || params.orgName,
          organization_name: params.orgName,
          phone: params.phone || null,
          status: 'approved',
          current_step: 4,
          accepted_terms: true,
          submitted_at: nowIso,
          updated_at: nowIso,
        })
        .select('id')
        .single();
      if (profErr) throw profErr;
      investorProfileId = createdProfile.id;
    }

    const { data: linkedCollab, error: linkErr } = await supabaseAdmin
      .from('collaborators')
      .update({
        auth_user_id: authUserId,
        investor_profile_id: investorProfileId,
        updated_at: nowIso,
      })
      .eq('id', params.collaborator.id)
      .eq('organization_id', params.orgId)
      .select('*')
      .single();
    if (linkErr) throw linkErr;

    const [hydrated] = await hydrateCollaborators([linkedCollab]);
    return {
      existingUser,
      email: cleanEmail,
      tempPassword,
      investorProfileId,
      collaborator: hydrated,
    };
  }

  static async resetInvestorPassword(
    id: string,
    orgId: string
  ): Promise<{ email: string; tempPassword: string; investorProfileId: string | null }> {
    const collab = await this.getById(id, orgId);
    if (!collab) {
      const err: any = new Error('Collaborator not found');
      err.status = 404;
      throw err;
    }
    if (collab.type !== 'Investor') {
      const err: any = new Error('Password reset is only available for Investor collaborators');
      err.status = 400;
      throw err;
    }

    let authUserId = collab.auth_user_id || null;
    if (!authUserId && collab.email) {
      const { data: u } = await supabaseAdmin
        .from('users')
        .select('id')
        .ilike('email', collab.email.trim().toLowerCase())
        .maybeSingle();
      if (u?.id) authUserId = u.id;
    }
    if (!authUserId) {
      const err: any = new Error('No linked auth account found for this investor');
      err.status = 404;
      throw err;
    }

    const tempPassword = generateTempPassword(14);
    const { data: existingAuth } = await supabaseAdmin.auth.admin.getUserById(authUserId);
    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        ...(existingAuth?.user?.user_metadata || {}),
        first_login_done: false,
      },
    });
    if (updErr) throw updErr;

    await supabaseAdmin
      .from('users')
      .update({
        first_login_done: false,
        must_change_password: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', authUserId);

    return {
      email: collab.email || existingAuth?.user?.email || '',
      tempPassword,
      investorProfileId: collab.investor_profile_id || null,
    };
  }

  static async getInvestorLinksForUser(userId: string): Promise<{
    investorProfileId: string | null;
    collaborators: Collaborator[];
  }> {
    const { data: profile } = await supabaseAdmin
      .from('investor_profiles')
      .select('id, collaborator_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!profile?.id) {
      return { investorProfileId: null, collaborators: [] };
    }

    const { data: collabRows, error } = await supabaseAdmin
      .from('collaborators')
      .select('*')
      .or(`auth_user_id.eq.${userId},investor_profile_id.eq.${profile.id}`)
      .order('created_at', { ascending: false });
    if (error) throw error;

    return {
      investorProfileId: profile.id,
      collaborators: await hydrateCollaborators(collabRows || []),
    };
  }
}
