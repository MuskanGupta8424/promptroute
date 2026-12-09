
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, signSessionToken } from '@/lib/auth';
import { createUserAccount, findUserByEmail } from '@/lib/server-store';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };

    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!name || !email.includes('@') || password.length < 8) {
      return NextResponse.json(
        {
          error:
            'Enter your name, a valid email, and a password of at least 8 characters.',
        },
        { status: 400 }
      );
    }

    const existing = await findUserByEmail(email);

    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email address already exists.' },
        { status: 409 }
      );
    }

    const user = await createUserAccount({
      name,
      email,
      password,
    });

    const token = signSessionToken(user.id);
    const res = NextResponse.json({ user }, { status: 201 });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (error) {
    // PostgreSQL unique violation: duplicate email (including concurrent requests)
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      return NextResponse.json(
        { error: 'An account with this email address already exists.' },
        { status: 409 }
      );
    }

    console.error('Registration error:', error);

    return NextResponse.json(
      { error: 'Unable to register account.' },
      { status: 500 }
    );
  }
}
