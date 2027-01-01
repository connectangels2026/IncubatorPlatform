import { NextResponse } from 'next/server';
import { signOut } from '@/backend/services/auth';
import { invalidateToken, logAuthEvent } from '@/backend/lib/session';

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.split(' ')[1];

    if (token) {
      await invalidateToken(token);
    }

    const { error } = await signOut();
    if (error) {
      console.warn('Supabase server signOut error (continuing cookie cleanup):', error.message);
    }

    await logAuthEvent('logout').catch(() => {});

    const response = NextResponse.json({ message: 'Logged out successfully' }, { status: 200 });

    // Always clear every auth cookie the app and Supabase set, even if server signOut errored.
    const authCookieNames = new Set([
      'refresh_token',
      'sb-access-token',
      'access_token',
      'token',
      'auth_token',
    ]);
    const cookieHeader = req.headers.get('cookie') || '';
    for (const pair of cookieHeader.split(';')) {
      const name = pair.split('=')[0]?.trim();
      if (name && name.startsWith('sb-')) {
        authCookieNames.add(name);
      }
    }
    for (const name of authCookieNames) {
      response.cookies.set(name, '', {
        path: '/',
        maxAge: 0,
        expires: new Date(0),
        httpOnly: true,
        sameSite: 'lax',
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
