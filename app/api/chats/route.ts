
import { NextRequest, NextResponse } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import { createUserChat, listUserChats } from '@/lib/server-store';
import { ModelId } from '@/lib/types';

export async function GET() {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const chats = await listUserChats(userId);
    return NextResponse.json({ chats });
  } catch (error) {
    console.error('List chats error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch chats.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      model?: ModelId;
    };

    const chat = await createUserChat(userId, body.title, body.model);

    return NextResponse.json({ chat }, { status: 201 });
  } catch (error) {
    console.error('Create chat error:', error);
    return NextResponse.json(
      { error: 'Failed to create chat.' },
      { status: 500 }
    );
  }
}
