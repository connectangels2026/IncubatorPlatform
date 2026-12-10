import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/backend/lib/supabaseAdmin';

const VALID_ROLES = ['startup', 'incubator_admin', 'incubator', 'mentor', 'investor'];

interface JwtPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

// Decode JWT without external library
function decodeJWT(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const payload = parts[1];
    // Add padding if needed
    const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
    const decoded = Buffer.from(padded, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  } catch (err) {
    console.error('JWT decode error:', err);
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const { role } = await req.json();

    // Validate role input
    if (!role || !VALID_ROLES.includes(role)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid role. Must be '${VALID_ROLES.join("' or '")}'`,
          code: 'INVALID_ROLE',
        },
        { status: 400 }
      );
    }

    // Get JWT token from Authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing or invalid Authorization header',
          code: 'MISSING_AUTH',
        },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);

    // Decode JWT to get user ID
    const decoded = decodeJWT(token);
    if (!decoded || !decoded.sub) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid token',
          code: 'INVALID_TOKEN',
        },
        { status: 401 }
      );
    }

    const userId = decoded.sub;
    const userEmail = decoded.email;

    // Try by auth user id mapped from JWT sub first, then by email
    let userData: any = null;
    let userError: any = null;
    let { data: userDataByAuth, error: authErr } = await supabaseAdmin
      .from('users')
      .select('id, role, email, full_name, first_name')
      .eq('id', userId)
      .maybeSingle();
    userData = userDataByAuth;
    userError = authErr;

    // If not found by id, try by email (in case id differs)
    if (!userData) {
      const { data: userDataByEmail, error: emailErr } = await supabaseAdmin
        .from('users')
        .select('id, role, email, full_name, first_name')
        .eq('email', userEmail)
        .maybeSingle();
      if (userDataByEmail) {
        userData = userDataByEmail;
        userError = null;
      }
    }

    // If user not found in DB, return error so user knows they must be signed up
    if (!userData) {
      console.warn('User not found in DB, skipping account init');
      return NextResponse.json(
        {
          success: false,
          error: 'User account not found. Please sign up first.',
          code: 'USER_NOT_FOUND',
        },
        { status: 404 }
      );
    }

    // Ensure userData exists
    if (!userData) {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to load user data',
          code: 'USER_DATA_FAILED',
        },
        { status: 500 }
      );
    }

    // If user already has the exact role selected, return cleanly
    if (userData.role && userData.role === role) {
      let redirect_to = '/auth/incubator-plans';
      if (userData.role === 'startup' || role === 'startup') {
        redirect_to = '/startup/application';
      } else if (userData.role === 'investor' || role === 'investor') {
        redirect_to = '/investor/onboarding';
      } else if (userData.role === 'mentor' || role === 'mentor') {
        const { data: existingMentor } = await supabaseAdmin
          .from('mentors')
          .select('id')
          .eq('user_id', userData.id)
          .is('deleted_at', null)
          .maybeSingle();
        redirect_to = existingMentor ? '/mentor/dashboard' : '/mentor/application-form';
      }
      const alreadySetRes = NextResponse.json(
        {
          success: true,
          message: 'Role already set',
          role: userData.role,
          redirect_to,
        },
        { status: 200 }
      );
      alreadySetRes.cookies.set('sb-access-token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60,
        path: '/',
      });
      return alreadySetRes;
    }

    const isStartupRole = role === 'startup';
    const isMentorRole = role === 'mentor';
    const isInvestorRole = role === 'investor';
    const dbRoleToAssign = isStartupRole
      ? 'startup'
      : isMentorRole
      ? 'mentor'
      : isInvestorRole
      ? 'investor'
      : 'pending_incubator';

    // Update user role in database - use the user's DB id (from lookup) not JWT sub
    const dbUserId = userData.id;
    const { error: updateError } = await supabaseAdmin
      .from('users')
      .update({ role: dbRoleToAssign })
      .eq('id', dbUserId);

    if (updateError) {
      console.error('Failed to update user role:', updateError);
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to update role in database',
          code: 'UPDATE_FAILED',
        },
        { status: 500 }
      );
    }

    // If startup role, immediately create corresponding startup record if it does not exist
    if (isStartupRole) {
      const cleanEmail = (userEmail || userData.email || '').trim().toLowerCase();
      let existingStartup: any = null;
      if (dbUserId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dbUserId)) {
        const { data: sById } = await supabaseAdmin
          .from('startups')
          .select('id')
          .eq('founder_id', dbUserId)
          .limit(1)
          .maybeSingle();
        if (sById) existingStartup = sById;
      }
      if (!existingStartup && cleanEmail) {
        const { data: sByEmail } = await supabaseAdmin
          .from('startups')
          .select('id')
          .ilike('founder_email', cleanEmail)
          .limit(1)
          .maybeSingle();
        if (sByEmail) existingStartup = sByEmail;
      }

      if (!existingStartup) {
        const startupName = `${userData.full_name || userData.founder_name || userData.first_name || cleanEmail.split('@')[0] || 'My'}'s Startup`;
        const startupPayload: Record<string, any> = {
          founder_id: dbUserId,
          founder_email: cleanEmail,
          founder_name: userData.full_name || userData.founder_name || userData.first_name || 'Founder',
          startup_name: startupName,
          stage: 'Idea',
          status: 'active',
          is_active: true,
          created_by: dbUserId,
        };

        let { error: insErr } = await supabaseAdmin.from('startups').insert(startupPayload);
        if (insErr && (insErr.message?.includes("'startup_name'") || (insErr as any).code === 'PGRST204')) {
          delete startupPayload.startup_name;
          startupPayload.name = startupName;
          const retryRes = await supabaseAdmin.from('startups').insert(startupPayload);
          insErr = retryRes.error;
        }
        if (insErr && ((insErr as any).code === '23503' || insErr.message?.includes('foreign key constraint'))) {
          startupPayload.created_by = null;
          startupPayload.founder_id = null;
          await supabaseAdmin.from('startups').insert(startupPayload);
        }
      }
    }

    // Also synchronize user_metadata in Supabase Auth
    if (userId) {
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          role: dbRoleToAssign,
          selected_role: role,
        },
      }).catch((metaErr) => {
        console.warn('Could not sync user_metadata role:', metaErr);
      });
    }

    // Determine redirect URL based on role
    const redirect_to = isStartupRole
      ? '/startup/application'
      : isInvestorRole
      ? '/investor/onboarding'
      : isMentorRole
      ? '/mentor/application-form'
      : '/auth/incubator-plans';

    // Return success response and ensure sb-access-token cookie is present for protected routes
    const response = NextResponse.json(
      {
        success: true,
        message: 'Role selected successfully',
        role: role,
        user_id: dbUserId,
        email: userEmail || userData.email,
        redirect_to: redirect_to,
      },
      { status: 200 }
    );
    response.cookies.set('sb-access-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (err: any) {
    console.error('Choose role error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'An error occurred',
        code: 'INTERNAL_ERROR',
      },
      { status: 500 }
    );
  }
}
