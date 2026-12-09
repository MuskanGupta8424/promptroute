
import { NextRequest, NextResponse } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import {
  getPublicUser,
  updateUserPreferences,
} from '@/lib/server-store';
import { UserPreferences } from '@/lib/types';

export async function GET() {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await getPublicUser(userId);

    if (!user) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    return NextResponse.json({ preferences: user.preferences });
  } catch (error) {
    console.error('Get preferences error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch preferences.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as Partial<UserPreferences>;

    const updated = await updateUserPreferences(userId, body);

    return NextResponse.json({
      user: updated,
      preferences: updated.preferences,
    });
  } catch (error) {
    console.error('Update preferences error:', error);
    return NextResponse.json(
      { error: 'Failed to save preferences.' },
      { status: 400 }
    );
  }
}
