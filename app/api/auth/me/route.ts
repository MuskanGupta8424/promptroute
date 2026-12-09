
import { NextResponse } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import { getPublicUser } from '@/lib/server-store';

export async function GET() {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json(
        { user: null, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const user = await getPublicUser(userId);

    if (!user) {
      return NextResponse.json(
        { user: null, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    return NextResponse.json({ user });
  } catch (error) {
    console.error('Get current user error:', error);

    return NextResponse.json(
      { user: null, error: 'Unable to fetch user.' },
      { status: 500 }
    );
  }
}
