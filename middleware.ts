import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, SESSION_COOKIE } from '@/lib/auth';

/**
 * يحمي لوحة الإدارة وبوابة المحلات بكلمة سر واحدة.
 * مفتوح دايماً: مسارات الـ API العامة (/api/v1) اللي التطبيقات بتستخدمها،
 * وملفات Next الثابتة، وصفحة الدخول نفسها.
 */
const OPEN_PREFIXES = ['/api/', '/_next/', '/favicon', '/login', '/robots.txt'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (OPEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const secret = process.env.ADMIN_PASSWORD;
  // لو مفيش كلمة سر متظبطة، منقفل الصفحات بدل ما نسيبها مفتوحة.
  if (!secret) {
    return new NextResponse('الموقع مقفول: كلمة السر غير مضبوطة على الخادم.', { status: 503 });
  }

  const ok = await verifyToken(req.cookies.get(SESSION_COOKIE)?.value, secret);
  if (ok) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
