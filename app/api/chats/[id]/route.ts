
import { NextRequest, NextResponse } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import {
  deleteUserChat,
  getUserChat,
  updateMessageFeedback,
} from '@/lib/server-store';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _req: NextRequest,
  context: RouteContext
) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const chat = await getUserChat(userId, id);

    if (!chat) {
      return NextResponse.json({ error: 'Chat not found.' }, { status: 404 });
    }

    return NextResponse.json({ chat });
  } catch (error) {
    console.error('Get chat error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch chat.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;

    const body = (await req.json()) as {
      messageId?: string;
      feedback?: 'up' | 'down' | null;
    };

    if (!body.messageId) {
      return NextResponse.json(
        { error: 'messageId is required.' },
        { status: 400 }
      );
    }

    if (
      body.feedback !== undefined &&
      body.feedback !== null &&
      body.feedback !== 'up' &&
      body.feedback !== 'down'
    ) {
      return NextResponse.json(
        { error: 'Invalid feedback value.' },
        { status: 400 }
      );
    }

    const updated = await updateMessageFeedback(
      userId,
      id,
      body.messageId,
      body.feedback ?? null
    );

    if (!updated) {
      return NextResponse.json(
        { error: 'Message not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: updated });
  } catch (error) {
  console.error('Update feedback error:', error);
  return NextResponse.json(
    {
      error: 'Failed to update feedback.',
      detail: error instanceof Error ? error.message : String(error),
    },
    { status: 500 }
  );
}
}

export async function DELETE(
  _req: NextRequest,
  context: RouteContext
) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const deleted = await deleteUserChat(userId, id);

    if (!deleted) {
      return NextResponse.json(
        { error: 'Chat not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete chat error:', error);
    return NextResponse.json(
      { error: 'Failed to delete chat.' },
      { status: 500 }
    );
  }
}
