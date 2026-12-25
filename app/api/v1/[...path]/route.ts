import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, SESSION_COOKIE } from '@/lib/auth';
import {
  listZones,
  updateZone,
  listOrders,
  setOrderStatus,
  stats,
  quote,
  listCategories,
  listMerchants,
  listProducts,
  createOrder,
  acceptOrder,
  verifyDelivery,
  markDelivered,
  getOrderDetail,
  createProduct,
  updateProduct,
  merchantProductsFor,
  adminMerchants,
  setMerchantStatus,
  setMerchantOpen,
  createMerchantSignup,
  listCouriers,
  setCourierStatus,
  listShipments,
  listComplaints,
  setComplaintStatus,
  listUsers,
  setUserRole,
  setUserStatus,
  reportSummary,
  getOrderTracking,
  reportCourierLocation,
} from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ORDER_STATUSES = [
  'placed', 'merchant_accepted', 'merchant_rejected', 'preparing', 'ready_for_pickup',
  'courier_assigned', 'picked_up', 'delivered',
  'cancelled_by_customer', 'cancelled_by_merchant', 'cancelled_by_admin', 'refunded',
];

/**
 * هيدرز CORS: تطبيق الويب (Flutter web) بينادي الـ API من أصل مختلف.
 * مفيش كوكيز على الـ API العام فـ "*" كافي؛ مسارات الإدارة محمية بالجلسة.
 */
const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

const withCors = (res: NextResponse) => {
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
};

const json = (body: unknown, status = 200) => withCors(NextResponse.json(body, { status }));
const fail = (message: string, status = 400) => withCors(NextResponse.json({ message }, { status }));


/** مسارات الإدارة وتسجيل المحلات محتاجة جلسة الدخول؛ باقي الـ API مفتوح للتطبيقات. */
async function guardAdmin(req: NextRequest, path: string[]): Promise<NextResponse | null> {
  const isAdminArea = path[0] === 'admin' || (path[0] === 'merchant' && path[1] === 'signup');
  if (!isAdminArea) return null;
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return NextResponse.json({ message: 'كلمة السر غير مضبوطة على الخادم' }, { status: 503 });
  const ok = await verifyToken(req.cookies.get(SESSION_COOKIE)?.value, secret);
  return ok ? null : NextResponse.json({ message: 'محتاج تسجيل دخول' }, { status: 401 });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const denied = await guardAdmin(req, path);
  if (denied) return denied;
  const [a, b, c] = path;
  const url = new URL(req.url);

  try {
    if (a === 'health' && !b) {
      return json({
        status: 'ok',
        service: 'wassalni-api',
        version: '0.1.0',
        time: new Date().toISOString(),
        dataSource: process.env.DATABASE_URL ? 'postgres' : 'no-database',
      });
    }

    if (a === 'stats' && b === 'overview') {
      return json(await stats());
    }

    if (a === 'zones' && !b) {
      const zones = await listZones(url.searchParams.get('active') === 'true');
      return json({ count: zones.length, zones });
    }

    if (a === 'categories' && !b) {
      const categories = await listCategories();
      return json({ count: categories.length, categories });
    }

    if (a === 'merchants' && !b) {
      const merchants = await listMerchants(
        url.searchParams.get('zone'),
        url.searchParams.get('category'),
      );
      return json({ count: merchants.length, merchants });
    }

    if (a === 'merchants' && b && c === 'products') {
      const products = await listProducts(b);
      return json({ count: products.length, merchantSlug: b, products });
    }

    if (a === 'products' && b) {
      const products = await merchantProductsFor(b);
      return json({ count: products.length, merchantSlug: b, products });
    }

    if (a === 'admin' && b === 'merchants') {
      const merchants = await adminMerchants(url.searchParams.get('status'));
      return json({ count: merchants.length, merchants });
    }

    if (a === 'admin' && b === 'couriers') {
      const couriers = await listCouriers(url.searchParams.get('status'));
      return json({ count: couriers.length, couriers });
    }

    if (a === 'admin' && b === 'shipments') {
      const shipments = await listShipments(url.searchParams.get('status'));
      return json({ count: shipments.length, shipments });
    }

    if (a === 'admin' && b === 'complaints') {
      const complaints = await listComplaints(url.searchParams.get('status'));
      return json({ count: complaints.length, complaints });
    }

    if (a === 'admin' && b === 'users') {
      const users = await listUsers(url.searchParams.get('role'));
      return json({ count: users.length, users });
    }

    if (a === 'admin' && b === 'reports') {
      return json(await reportSummary());
    }

    if (a === 'orders' && !b) {
      const orders = await listOrders(url.searchParams.get('status'), url.searchParams.get('zone'));
      return json({ count: orders.length, orders });
    }

    if (a === 'orders' && b && c === 'track') {
      try {
        return json(await getOrderTracking(b));
      } catch (e) {
        if ((e as Error).message === 'NO_ORDER') return fail('الطلب غير موجود', 404);
        return fail(`تعذر تحميل التتبع: ${(e as Error).message}`, 500);
      }
    }

    if (a === 'orders' && b) {
      const order = await getOrderDetail(b);
      return order ? json(order) : fail('الطلب غير موجود', 404);
    }

    return fail('المسار غير موجود', 404);
  } catch (e) {
    return fail(`خطأ في الخادم: ${(e as Error).message}`, 500);
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const denied = await guardAdmin(req, path);
  if (denied) return denied;
  const [a, b, c] = path;
  try {
    if (a === 'admin' && b === 'merchants' && c) {
      const body = await req.json().catch(() => ({}));
      try {
        if (typeof body?.isOpen === 'boolean' && body?.status === undefined) {
          return json(await setMerchantOpen(c, body.isOpen));
        }
        const status = String(body?.status ?? '');
        if (!['pending', 'active', 'suspended', 'closed'].includes(status)) {
          return fail('حالة محل غير معروفة');
        }
        return json(await setMerchantStatus(c, status));
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_MERCHANT') return fail('المحل غير موجود', 404);
        return fail(`تعذر تعديل المحل: ${msg}`, 500);
      }
    }

    if (a === 'admin' && b === 'couriers' && c) {
      const body = await req.json().catch(() => ({}));
      const status = String(body?.status ?? '');
      if (!['pending', 'approved', 'suspended', 'rejected'].includes(status)) {
        return fail('حالة مندوب غير معروفة');
      }
      try {
        return json(await setCourierStatus(c, status));
      } catch (e) {
        if ((e as Error).message === 'NO_COURIER') return fail('المندوب غير موجود', 404);
        return fail(`تعذر تعديل المندوب: ${(e as Error).message}`, 500);
      }
    }

    if (a === 'admin' && b === 'complaints' && c) {
      const body = await req.json().catch(() => ({}));
      const status = String(body?.status ?? '');
      if (!['open', 'in_progress', 'resolved', 'rejected'].includes(status)) {
        return fail('حالة شكوى غير معروفة');
      }
      try {
        return json(await setComplaintStatus(c, status, body?.note));
      } catch (e) {
        if ((e as Error).message === 'NO_COMPLAINT') return fail('الشكوى غير موجودة', 404);
        return fail(`تعذر تعديل الشكوى: ${(e as Error).message}`, 500);
      }
    }

    if (a === 'admin' && b === 'users' && c) {
      const body = await req.json().catch(() => ({}));
      try {
        if (body?.role !== undefined) {
          const role = String(body.role);
          if (!['customer', 'courier', 'merchant', 'admin', 'support'].includes(role)) {
            return fail('دور غير معروف');
          }
          return json(await setUserRole(c, role));
        }
        const status = String(body?.status ?? '');
        if (!['pending', 'active', 'suspended'].includes(status)) return fail('حالة حساب غير معروفة');
        return json(await setUserStatus(c, status));
      } catch (e) {
        if ((e as Error).message === 'NO_USER') return fail('المستخدم غير موجود', 404);
        return fail(`تعذر تعديل المستخدم: ${(e as Error).message}`, 500);
      }
    }

    if (a === 'products' && b) {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await updateProduct(b, body ?? {}));
      } catch (e) {
        return fail(`تعذر تعديل المنتج: ${(e as Error).message}`, 500);
      }
    }

    if (a === 'zones' && b) {
      const body = await req.json().catch(() => ({}));
      const zone = await updateZone(b, body ?? {});
      return zone ? json({ updated: true, zone }) : fail('المنطقة غير موجودة', 404);
    }
    return fail('المسار غير موجود', 404);
  } catch (e) {
    return fail(`خطأ في الخادم: ${(e as Error).message}`, 500);
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const denied = await guardAdmin(req, path);
  if (denied) return denied;
  const [a, b, c] = path;

  try {
    if (a === 'merchant' && b === 'signup') {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await createMerchantSignup(body ?? {}), 201);
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'BAD_NAME') return fail('اسم المحل لازم ٣ حروف على الأقل');
        if (msg === 'BAD_PHONE') return fail('رقم تليفون غير صحيح');
        return fail(`تعذر تسجيل المحل: ${msg}`, 500);
      }
    }

    if (a === 'couriers' && (b === 'location' || (b === 'me' && c === 'location'))) {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await reportCourierLocation({
          courierPhone: String(body?.courierPhone ?? ''),
          lat: Number(body?.lat),
          lng: Number(body?.lng),
          accuracyM: body?.accuracyM == null ? undefined : Number(body.accuracyM),
        }), 201);
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_COURIER') return fail('المندوب غير موجود', 404);
        if (msg === 'BAD_POINT') return fail('إحداثيات غير صحيحة');
        return fail(`تعذر تسجيل الموقع: ${msg}`, 500);
      }
    }

    if (a === 'products' && !b) {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await createProduct(body ?? {}), 201);
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_NAME') return fail('اسم المنتج مطلوب');
        if (msg === 'BAD_PRICE') return fail('السعر لازم يكون أكبر من صفر');
        if (msg === 'NO_MERCHANT') return fail('المحل غير موجود', 404);
        return fail(`تعذر إضافة المنتج: ${msg}`, 500);
      }
    }

    if (a === 'orders' && !b) {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await createOrder(body ?? {}), 201);
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_ITEMS') return fail('السلة فاضية');
        if (msg === 'NO_MERCHANT') return fail('المحل غير موجود', 404);
        if (msg.startsWith('NO_PRODUCT')) return fail('فيه منتج غير موجود', 404);
        return fail(`تعذر إنشاء الطلب: ${msg}`, 500);
      }
    }

    if (a === 'orders' && b && c === 'accept') {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await acceptOrder(b, body?.courierPhone));
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_ORDER') return fail('الطلب غير موجود', 404);
        if (msg === 'NO_COURIER') return fail('مفيش مندوب متاح', 409);
        return fail(`تعذر قبول الطلب: ${msg}`, 500);
      }
    }

    if (a === 'orders' && b && (c === 'deliver' || c === 'delivered')) {
      try {
        return json(await markDelivered(b));
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_ORDER') return fail('الطلب غير موجود', 404);
        return fail(`تعذر تأكيد التسليم: ${msg}`, 500);
      }
    }

    if (a === 'orders' && b && c === 'verify') {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await verifyDelivery(b, String(body?.otp ?? '')));
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'BAD_OTP') return fail('كود التسليم غير صحيح', 400);
        return fail(`تعذر تأكيد التسليم: ${msg}`, 500);
      }
    }

    if (a === 'orders' && b && c === 'status') {
      const body = await req.json().catch(() => ({}));
      const next = body?.status;
      if (!next || !ORDER_STATUSES.includes(next)) {
        return fail(`حالة غير معروفة. الحالات المسموحة: ${ORDER_STATUSES.join(', ')}`);
      }
      const result = await setOrderStatus(b, next);
      return result ? json(result) : fail('الطلب غير موجود', 404);
    }

    if (a === 'pricing' && b === 'quote') {
      const body = await req.json().catch(() => ({}));
      try {
        return json(await quote(body ?? {}));
      } catch (e) {
        const msg = (e as Error).message ?? '';
        if (msg === 'NO_ZONE') return fail('لا توجد منطقة خدمة لهذا الموقع');
        if (msg.startsWith('ZONE_INACTIVE')) return fail(`منطقة ${msg.split(':')[1]} لم تُفعّل بعد`, 409);
        if (msg === 'NO_DISTANCE') return fail('لازم نقطة استلام ونقطة تسليم أو مسافة');
        return fail(`تعذر حساب السعر: ${msg}`, 500);
      }
    }

    if (a === 'auth' && b === 'request-otp') {
      const body = await req.json().catch(() => ({}));
      const phone = String(body?.phone ?? '').trim();
      if (!/^\+20\d{10}$/.test(phone)) return fail('رقم غير صحيح. الصيغة: +20xxxxxxxxxx');
      const devMode = !process.env.SMS_PROVIDER;
      return json({
        sent: true,
        phone,
        channel: devMode ? 'dev-log' : 'sms',
        expiresInSeconds: 120,
        ...(devMode ? { devCode: '123456' } : {}),
      });
    }

    if (a === 'auth' && b === 'verify-otp') {
      const body = await req.json().catch(() => ({}));
      if (!body?.phone || !body?.code) return fail('مطلوب رقم الهاتف والكود');
      if (body.code !== '123456') return fail('الكود غير صحيح', 401);
      return json({
        verified: true,
        phone: body.phone,
        token: 'demo-token-' + Buffer.from(String(body.phone)).toString('base64url'),
        role: 'customer',
      });
    }

    return fail('المسار غير موجود', 404);
  } catch (e) {
    return fail(`خطأ في الخادم: ${(e as Error).message}`, 500);
  }
}
