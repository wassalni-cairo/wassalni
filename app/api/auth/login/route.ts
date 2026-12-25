import { NextRequest, NextResponse } from 'next/server';
import { createToken, SESSION_COOKIE, SESSION_MAX_AGE } from '@/lib/auth';

/** POST /api/auth/login  { password } -> يظبط كوكي الجلسة لو الكلمة صح. */
export async function POST(req: NextRequest) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) {
    return NextResponse.json({ message: 'كلمة السر غير مضبوطة على الخادم' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const password = String(body?.password ?? '');

  // مقارنة بزمن ثابت
  const a = password.padEnd(64, '\0');
  const b = secret.padEnd(64, '\0');
  let diff = password.length === secret.length ? 0 : 1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  if (diff !== 0) {
    return NextResponse.json({ message: 'كلمة السر غلط' }, { status: 401 });
  }

  const token = await createToken(secret);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

/** POST /api/auth/logout -> يمسح الجلسة. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
