
import { NextRequest, NextResponse } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import { getUsageStatsSummary } from '@/lib/server-store';

export async function GET(req: NextRequest) {
  try {
    const userId = await getActiveUserIdFromCookies();

    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const rangeParam = req.nextUrl.searchParams.get('range');

    const range: '7d' | '30d' | '24h' =
      rangeParam === '30d' || rangeParam === '24h'
        ? rangeParam
        : '7d';

    const summary = await getUsageStatsSummary(range);

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Stats summary error:', error);

    return NextResponse.json(
      { error: 'Failed to fetch usage statistics.' },
      { status: 500 }
    );
  }
}
