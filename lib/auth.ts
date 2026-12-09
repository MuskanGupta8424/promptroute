
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE_NAME = 'promptroute_session';

const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

function getSigningSecret(): string {
  const secret = process.env.SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'SESSION_SECRET must be configured with at least 32 characters.'
    );
  }

  return secret;
}

export function hashPassword(password: string, salt?: string): string {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');

  const derived = crypto
    .scryptSync(password, usedSalt, 64)
    .toString('hex');

  return `${usedSalt}:${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string
): boolean {
  try {
    const [salt, expectedHex] = storedHash.split(':');

    if (!salt || !expectedHex || !/^[a-f0-9]{128}$/i.test(expectedHex)) {
      return false;
    }

    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');

    return (
      derived.length === expected.length &&
      crypto.timingSafeEqual(derived, expected)
    );
  } catch {
    return false;
  }
}

export function signSessionToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000);

  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      iat: now,
      exp: now + SESSION_DURATION_SECONDS,
    }),
    'utf8'
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string): string | null {
  try {
    const parts = token.split('.');

    if (parts.length !== 2) return null;

    const [payload, signature] = parts;

    const expectedSignature = crypto
      .createHmac('sha256', getSigningSecret())
      .update(payload)
      .digest('base64url');

    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as {
      uid?: string;
      iat?: number;
      exp?: number;
    };

    const now = Math.floor(Date.now() / 1000);

    if (
      !decoded.uid ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.iat !== 'number' ||
      decoded.exp <= now ||
      decoded.iat > now
    ) {
      return null;
    }

    return decoded.uid;
  } catch {
    return null;
  }
}

export async function getActiveUserIdFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();

  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) return null;

  return verifySessionToken(token);
}

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return 'PR';

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return (
    parts[0][0] + parts[parts.length - 1][0]
  ).toUpperCase();
}
