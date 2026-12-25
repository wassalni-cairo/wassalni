/**
 * جلسة الدخول للوحة الإدارة وبوابة المحلات.
 *
 * التوكن = "<exp>.<hmac(exp)>"؛ التوقيع بـ HMAC-SHA256 بمفتاح = كلمة السر (Secret على الـ Worker).
 * مفيش أي كلمة سر في الكود — تُقرأ من `process.env.ADMIN_PASSWORD` وقت التشغيل.
 * الـ API العام (/api/v1) مستثنى من الحماية لأنه بيخدم التطبيقات.
 */
const COOKIE = 'wassalni_session';
const TTL_SECONDS = 60 * 60 * 24 * 7;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmac(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toHex(sig);
}

export async function createToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const sig = await hmac(String(exp), secret);
  return `${exp}.${sig}`;
}

export async function verifyToken(token: string | undefined, secret: string | undefined): Promise<boolean> {
  if (!token || !secret) return false;
  const [expRaw, sig] = token.split('.');
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || !sig) return false;
  if (exp * 1000 < Date.now()) return false;
  const expected = await hmac(String(exp), secret);
  // مقارنة بزمن ثابت
  if (sig.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export const SESSION_COOKIE = COOKIE;
export const SESSION_MAX_AGE = TTL_SECONDS;
