import { NextRequest, NextResponse } from 'next/server';
import { createToken, SESSION_COOKIE, SESSION_MAX_AGE } from '@/lib/auth';

/**
 * POST /api/auth/login  { email?, password }
 * - password لوحده: أي حساب كلمة سره مطابقة (زي الأول بالظبط).
 * - email + password: الحساب لازم يكون مطابق للاتنين.
 * الحسابات بتتقرأ من متغيرات البيئة، ومفيش أي كلمة سر في الكود.
 */
type Account = { email: string; password: string; role: string; name: string };

const USER_COOKIE = 'wassalni_user';

function accounts(): Account[] {
  const list: Account[] = [];
  const owner = process.env.ADMIN_PASSWORD;
  if (owner) {
    list.push({
      email: (process.env.ADMIN_EMAIL || 'owner@wassalni.local').toLowerCase(),
      password: owner,
      role: 'owner',
      name: process.env.ADMIN_NAME || 'المالك',
    });
  }
  for (const n of ['2', '3', '4']) {
    const email = process.env[`ADMIN_EMAIL_${n}`];
    const password = process.env[`ADMIN_PASSWORD_${n}`];
    if (email && password) {
      list.push({
        email: email.toLowerCase(),
        password,
        role: process.env[`ADMIN_ROLE_${n}`] || 'admin',
        name: process.env[`ADMIN_NAME_${n}`] || email,
      });
    }
  }
  return list;
}

function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export async function POST(req: NextRequest) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) {
    return NextResponse.json({ message: 'كلمة السر غير مضبوطة على الخادم' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const password = String(body?.password ?? '');
  const email = String(body?.email ?? '').trim().toLowerCase();
  const list = accounts();

  let match: Account | undefined;
  if (email) {
    match = list.find((a) => a.email === email && safeEqual(password, a.password));
  } else {
    match = list.find((a) => safeEqual(password, a.password));
  }

  if (!match) {
    return NextResponse.json({ message: email ? 'الإيميل أو كلمة السر غلط' : 'كلمة السر غلط' }, { status: 401 });
  }

  const token = await createToken(secret);
  const res = NextResponse.json({ ok: true, email: match.email, role: match.role, name: match.name });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  res.cookies.set(USER_COOKIE, encodeURIComponent(`${match.name}|${match.email}|${match.role}`), {
    httpOnly: false,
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
  res.cookies.set(USER_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
