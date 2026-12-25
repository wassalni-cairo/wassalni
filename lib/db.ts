import { Pool } from 'pg';
import { readEnv, readEnvFile } from './env';

/**
 * Data access for the API routes.
 *
 * على Render (Node) بنستخدم اتصال TCP عادي عبر pg، لأن درايفر Neon HTTP
 * (fetch) بيرجع "fetch failed" من شبكة Render. نفس واجهة الاستخدام
 * (tagged template) محفوظة، فباقي الكود ما اتغيرش.
 */
export const num = (v: unknown) => (v == null ? 0 : Number(v));

type Sql = ((strings: TemplateStringsArray, ...values: unknown[]) => Promise<any[]>) & {
  query: (text: string, values?: unknown[]) => Promise<any[]>;
};

let cached: { url: string; sql: Sql } | null = null;

function connectionUrl(): string | undefined {
  // الأفضلية للملف المحفوظ في المستودع، لأن لوحة الاستضافة بتبوّظ اللصق.
  const raw = readEnvFile('DATABASE_URL') ?? readEnv('DATABASE_URL') ?? '';
  const match = raw.match(/postgres(?:ql)?:\/\/[^\s"'<>]+/);
  const url = (match ? match[0] : raw.trim()) || undefined;
  return url;
}

function makeSql(url: string): Sql {
  const pool = new Pool({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  const run = (text: string, values: unknown[]) => pool.query(text, values).then((r) => r.rows);
  const tag = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0];
    for (let i = 0; i < values.length; i++) text += `$${i + 1}${strings[i + 1]}`;
    return run(text, values);
  }) as Sql;
  tag.query = (text: string, values: unknown[] = []) => run(text, values);
  return tag;
}

function db(): Sql {
  const url = connectionUrl();
  if (!url) throw new Error('NO_DATABASE');
  if (!cached || cached.url !== url) cached = { url, sql: makeSql(url) };
  return cached.sql;
}

export interface ZoneDto {
  code: string;
  nameAr: string;
  governorate: string;
  isActive: boolean;
  launchPhase: number;
  baseFee: number;
  perKmFee: number;
  minFee: number;
  maxFee: number;
  courierSharePct: number;
  targetCouriers: number;
}

const zoneRow = (r: Record<string, unknown>): ZoneDto => ({
  code: r.code as string,
  nameAr: r.name_ar as string,
  governorate: r.governorate as string,
  isActive: r.is_active as boolean,
  launchPhase: r.launch_phase as number,
  baseFee: num(r.base_fee),
  perKmFee: num(r.per_km_fee),
  minFee: num(r.min_fee),
  maxFee: num(r.max_fee),
  courierSharePct: num(r.courier_share_pct),
  targetCouriers: r.target_couriers as number,
});

export async function listZones(activeOnly = false): Promise<ZoneDto[]> {
  const rows = await db()`
    SELECT code, name_ar, governorate, is_active, launch_phase, base_fee, per_km_fee,
           min_fee, max_fee, courier_share_pct, target_couriers
      FROM service_zones
     WHERE (${activeOnly}::boolean IS NOT TRUE) OR is_active
     ORDER BY launch_phase`;
  return rows.map(zoneRow);
}

export async function updateZone(
  code: string,
  patch: { isActive?: boolean; baseFee?: number; perKmFee?: number },
): Promise<ZoneDto | null> {
  const rows = await db()`
    UPDATE service_zones
       SET is_active  = COALESCE(${patch.isActive ?? null}::boolean, is_active),
           base_fee   = COALESCE(${patch.baseFee ?? null}::numeric, base_fee),
           per_km_fee = COALESCE(${patch.perKmFee ?? null}::numeric, per_km_fee)
     WHERE code = ${code}
     RETURNING code, name_ar, governorate, is_active, launch_phase, base_fee, per_km_fee,
               min_fee, max_fee, courier_share_pct, target_couriers`;
  return rows.length ? zoneRow(rows[0]) : null;
}

/**
 * أعمدة بيانات العميل على الطلب نفسه (اسم/تليفون/عنوان) — بتتضاف لو مش موجودة.
 * العميل بيدخلها وقت الطلب في التطبيق، وبتظهر في اللوحة وتطبيق المندوب.
 */
let orderColsReady: Promise<void> | null = null;
export function ensureOrderColumns(): Promise<void> {
  if (!orderColsReady) {
    const sql = db();
    orderColsReady = (async () => {
      try {
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name text`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_phone text`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS address_text text`;
      } catch (_) {
        orderColsReady = null;
      }
    })();
  }
  return orderColsReady;
}

export async function listOrders(status?: string | null, zone?: string | null) {
  await ensureOrderColumns();
  const rows = await db()`
    SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total,
           o.distance_km, o.created_at,
           COALESCE(o.customer_name, u.full_name) AS customer_name,
           COALESCE(o.customer_phone, u.phone) AS customer_phone,
           o.address_text,
           m.slug AS merchant_slug, z.code AS zone_code
      FROM orders o
      JOIN users u ON u.id = o.customer_id
      JOIN merchants m ON m.id = o.merchant_id
      JOIN service_zones z ON z.id = o.zone_id
     WHERE (${status ?? null}::text IS NULL OR o.status::text = ${status ?? null})
       AND (${zone ?? null}::text IS NULL OR z.code = ${zone ?? null})
     ORDER BY o.created_at DESC
     LIMIT 200`;
  return rows.map((r) => ({
    id: r.id as string,
    orderNumber: r.order_number as string,
    customerName: r.customer_name as string,
    customerPhone: r.customer_phone as string,
    address: (r.address_text as string | null) ?? null,
    merchantSlug: r.merchant_slug as string,
    zoneCode: r.zone_code as string,
    status: r.status as string,
    subtotal: num(r.subtotal),
    deliveryFee: num(r.delivery_fee),
    total: num(r.total),
    distanceKm: r.distance_km == null ? null : num(r.distance_km),
    createdAt:
      r.created_at instanceof Date ? (r.created_at as Date).toISOString() : String(r.created_at),
  }));
}

/** Update + history row in one statement, so it is atomic without a transaction. */
export async function setOrderStatus(idOrNumber: string, next: string) {
  const rows = await db()`
    WITH target AS (
      SELECT id, order_number, status::text AS status FROM orders
       WHERE id::text = ${idOrNumber} OR order_number = ${idOrNumber}
       LIMIT 1
    ), updated AS (
      UPDATE orders o SET status = ${next}::order_status
        FROM target t WHERE o.id = t.id
      RETURNING o.id
    ), logged AS (
      INSERT INTO order_status_history (order_id, from_status, to_status)
      SELECT t.id, t.status::order_status, ${next}::order_status FROM target t
      RETURNING order_id
    )
    SELECT t.order_number, t.status AS from_status, ${next}::text AS to_status FROM target t`;
  if (rows.length === 0) return null;
  return {
    orderNumber: rows[0].order_number as string,
    from: rows[0].from_status as string,
    to: rows[0].to_status as string,
  };
}

export async function stats() {
  const rows = await db()`
    SELECT
      (SELECT count(*) FROM orders WHERE status::text IN
         ('placed','merchant_accepted','preparing','ready_for_pickup','courier_assigned','picked_up')) AS active_orders,
      (SELECT count(*) FROM orders WHERE status::text = 'delivered') AS delivered_orders,
      (SELECT count(*) FROM orders) AS total_orders,
      (SELECT COALESCE(sum(total),0) FROM orders) AS gmv,
      (SELECT count(*) FROM merchants) AS merchants,
      (SELECT count(*) FROM couriers WHERE is_available AND status = 'approved') AS couriers_online,
      (SELECT count(*) FROM service_zones WHERE is_active) AS active_zones`;
  const r = rows[0];
  return {
    activeOrders: num(r.active_orders),
    deliveredOrders: num(r.delivered_orders),
    totalOrders: num(r.total_orders),
    gmv: num(r.gmv),
    merchants: num(r.merchants),
    couriersOnline: num(r.couriers_online),
    activeZones: num(r.active_zones),
    currency: 'EGP',
  };
}

export async function quote(input: {
  zoneCode?: string;
  serviceType?: 'merchant_order' | 'personal_shipment';
  pickup?: { lat: number; lng: number };
  dropoff?: { lat: number; lng: number };
  distanceKm?: number;
}) {
  const sql = db();
  const serviceType =
    input.serviceType === 'personal_shipment' ? 'personal_shipment' : 'merchant_order';

  type ZoneRow = { id: string; code: string; name_ar: string; is_active: boolean };
  let zone: ZoneRow | null = null;
  if (input.zoneCode) {
    const r = await sql`
      SELECT id, code, name_ar, is_active FROM service_zones WHERE code = ${input.zoneCode}`;
    zone = (r[0] as ZoneRow | undefined) ?? null;
  } else if (input.pickup) {
    const r = await sql`
      SELECT id, code, name_ar, is_active FROM service_zones
       WHERE id = zone_for_point(${input.pickup.lat}::float8, ${input.pickup.lng}::float8)
       LIMIT 1`;
    zone = (r[0] as ZoneRow | undefined) ?? null;
  }
  if (!zone) throw new Error('NO_ZONE');
  if (!zone.is_active) throw new Error(`ZONE_INACTIVE:${zone.name_ar}`);

  let distance = input.distanceKm;
  if (distance == null) {
    if (!input.pickup || !input.dropoff) throw new Error('NO_DISTANCE');
    const r = await sql`
      SELECT estimate_distance_km(
        ST_SetSRID(ST_MakePoint(${input.pickup.lng}::float8, ${input.pickup.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${input.dropoff.lng}::float8, ${input.dropoff.lat}::float8), 4326)::geography
      ) AS km`;
    distance = num(r[0].km);
  }

  const priced = await sql`
    SELECT * FROM quote_delivery_fee(${zone.id}::uuid, ${distance}::numeric, ${serviceType}::service_type)`;
  if (priced.length === 0) throw new Error('NO_PRICING_RULE');
  const q = priced[0];
  return {
    zoneCode: zone.code,
    serviceType,
    distanceKm: num(q.distance_km),
    fee: num(q.fee),
    courierShare: num(q.courier_share),
    currency: 'EGP',
    withinCoverage: true,
    source: 'postgres-function',
  };
}

/* ==========================================================================
 * Customer journey: browse -> cart -> order -> courier -> delivery OTP
 * ========================================================================== */

export async function listCategories() {
  const rows = await db()`
    SELECT id, name_ar, slug, icon, sort_order FROM merchant_categories
     WHERE is_active ORDER BY sort_order`;
  return rows.map((r) => ({
    id: r.id as string,
    nameAr: r.name_ar as string,
    slug: r.slug as string,
    icon: r.icon as string | null,
  }));
}

export async function listMerchants(zone?: string | null, category?: string | null) {
  const rows = await db()`
    SELECT m.id, m.name_ar, m.slug, m.phone, m.is_open, m.rating_avg, m.rating_count,
           m.description, c.slug AS category_slug, c.name_ar AS category_name, z.code AS zone_code,
           ST_Y(m.geom::geometry) AS lat, ST_X(m.geom::geometry) AS lng
      FROM merchants m
      LEFT JOIN merchant_categories c ON c.id = m.category_id
      LEFT JOIN service_zones z ON z.id = m.zone_id
     WHERE m.status = 'active'
       AND (${zone ?? null}::text IS NULL OR z.code = ${zone ?? null})
       AND (${category ?? null}::text IS NULL OR c.slug = ${category ?? null})
     ORDER BY m.is_open DESC, m.rating_avg DESC`;
  return rows.map((r) => ({
    id: r.id as string,
    nameAr: r.name_ar as string,
    slug: r.slug as string,
    phone: r.phone as string | null,
    isOpen: r.is_open as boolean,
    rating: num(r.rating_avg),
    ratingCount: num(r.rating_count),
    description: r.description as string | null,
    categorySlug: r.category_slug as string | null,
    categoryName: r.category_name as string | null,
    zoneCode: r.zone_code as string | null,
    lat: num(r.lat),
    lng: num(r.lng),
  }));
}

export async function listProducts(merchantSlug: string) {
  const rows = await db()`
    SELECT p.id, p.name_ar, p.description, p.base_price, p.image_url,
           v.id AS variant_id, v.name_ar AS variant_name, v.price AS variant_price,
           i.quantity
      FROM products p
      JOIN merchants m ON m.id = p.merchant_id
      LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
      LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE m.slug = ${merchantSlug} AND p.is_active
     ORDER BY p.sort_order, p.name_ar`;
  return rows.map((r) => ({
    id: r.id as string,
    nameAr: r.name_ar as string,
    description: r.description as string | null,
    price: num(r.variant_price ?? r.base_price),
    imageUrl: r.image_url as string | null,
    variantId: r.variant_id as string | null,
    variantName: r.variant_name as string | null,
    stock: r.quantity == null ? null : num(r.quantity),
  }));
}

export interface NewOrderItem {
  productId: string;
  quantity: number;
}

export interface NewOrderInput {
  merchantSlug: string;
  items: NewOrderItem[];
  address?: { label?: string; line1?: string; lat?: number; lng?: number };
  note?: string;
  customerPhone?: string;
  customerName?: string;
}

/** Creates an order priced by quote_delivery_fee(); returns the order + delivery OTP. */
export async function createOrder(input: NewOrderInput) {
  await ensureOrderColumns();
  const sql = db();
  const items = (input.items ?? []).filter((i) => i && i.productId && i.quantity > 0);
  if (items.length === 0) throw new Error('NO_ITEMS');

  const merchantRows = await sql`
    SELECT m.id, m.zone_id, m.name_ar, m.geom AS merchant_geom
      FROM merchants m WHERE m.slug = ${input.merchantSlug} AND m.status = 'active' LIMIT 1`;
  if (merchantRows.length === 0) throw new Error('NO_MERCHANT');
  const merchant = merchantRows[0];

  const customerRows = await sql`
    SELECT u.id, a.id AS address_id
      FROM users u
      LEFT JOIN user_addresses a ON a.user_id = u.id AND a.is_default
     WHERE u.role = 'customer' AND u.deleted_at IS NULL
     ORDER BY u.created_at LIMIT 1`;
  if (customerRows.length === 0) throw new Error('NO_CUSTOMER');
  const customer = customerRows[0];

  // Price the items from the database, never from the client.
  let subtotal = 0;
  const priced: { productId: string; name: string; unitPrice: number; quantity: number }[] = [];
  for (const it of items) {
    const p = await sql`
      SELECT p.id, p.name_ar, COALESCE(v.price, p.base_price) AS price
        FROM products p
        LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
       WHERE p.id = ${it.productId}::uuid AND p.merchant_id = ${merchant.id}::uuid
       LIMIT 1`;
    if (p.length === 0) throw new Error(`NO_PRODUCT:${it.productId}`);
    const price = num(p[0].price);
    subtotal += price * it.quantity;
    priced.push({
      productId: p[0].id as string,
      name: p[0].name_ar as string,
      unitPrice: price,
      quantity: it.quantity,
    });
  }

  const lat = input.address?.lat ?? 29.9625;
  const lng = input.address?.lng ?? 31.2585;
  const distRows = await sql`
    SELECT estimate_distance_km(
      ${merchant.merchant_geom}::geography,
      ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)::geography) AS km`;
  const distance = num(distRows[0].km);

  const feeRows = await sql`
    SELECT * FROM quote_delivery_fee(${merchant.zone_id}::uuid, ${distance}::numeric, 'merchant_order'::service_type)`;
  if (feeRows.length === 0) throw new Error('NO_PRICING_RULE');
  const deliveryFee = num(feeRows[0].fee);
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  let addressId = customer.address_id as string | null;
  if (!addressId) {
    const addr = await sql`
      INSERT INTO user_addresses (user_id, label, line1, area, city, governorate, geom, is_default)
      VALUES (${customer.id}::uuid, ${input.address?.label ?? 'البيت'},
              ${input.address?.line1 ?? 'عنوان تجريبي'},
              'المعادي', 'القاهرة', 'القاهرة',
              ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)::geography, true)
      RETURNING id`;
    addressId = addr[0].id as string;
  }

  const customerName = (input.customerName ?? '').trim() || null;
  const customerPhone = (input.customerPhone ?? '').trim() || null;
  const addressText = (input.address?.line1 ?? '').trim() || null;

  // الاسم والتليفون بيوصلوا مع الطلب، وبنحدّث بيهم حساب العميل كمان.
  if (customerName || customerPhone) {
    try {
      await sql`
        UPDATE users SET full_name = COALESCE(${customerName}, full_name),
                         phone = COALESCE(${customerPhone}, phone)
         WHERE id = ${customer.id}::uuid`;
    } catch (_) {
      // لو التحديث فشل منكملش الطلب يفشل — البيانات محفوظة على الطلب نفسه.
    }
  }

  const created = await sql`
    INSERT INTO orders (customer_id, merchant_id, zone_id, address_id, status, payment_method,
                        subtotal, delivery_fee, total, distance_km, notes,
                        customer_name, customer_phone, address_text)
    VALUES (${customer.id}::uuid, ${merchant.id}::uuid, ${merchant.zone_id}::uuid,
            ${addressId}::uuid, 'placed', 'cash_on_delivery',
            ${subtotal}::numeric, ${deliveryFee}::numeric, ${total}::numeric,
            ${distance}::numeric, ${input.note ?? null},
            ${customerName}, ${customerPhone}, ${addressText})
    RETURNING id, order_number, status, subtotal, delivery_fee, total, distance_km, created_at`;
  const order = created[0];

  for (const line of priced) {
    await sql`
      INSERT INTO order_items (order_id, product_id, name_snapshot, unit_price, quantity, line_total)
      VALUES (${order.id}::uuid, ${line.productId}::uuid, ${line.name},
              ${line.unitPrice}::numeric, ${line.quantity}::int, ${line.unitPrice * line.quantity}::numeric)`;
  }
  await sql`
    INSERT INTO order_status_history (order_id, from_status, to_status, note)
    VALUES (${order.id}::uuid, NULL, 'placed', 'أنشأ الطلب من تطبيق العميل')`;

  return {
    id: order.id as string,
    orderNumber: order.order_number as string,
    status: order.status as string,
    subtotal: num(order.subtotal),
    deliveryFee: num(order.delivery_fee),
    total: num(order.total),
    distanceKm: num(order.distance_km),
    merchantName: merchant.name_ar as string,
    customerName,
    customerPhone,
    address: addressText,
    items: priced,
  };
}

/** Courier accepts an order: assigns the courier and mints a 4-digit delivery OTP. */
export async function acceptOrder(orderNumber: string, courierPhone?: string) {
  const sql = db();
  const courierRows = courierPhone
    ? await sql`SELECT id FROM couriers WHERE user_id = (SELECT id FROM users WHERE phone = ${courierPhone}) LIMIT 1`
    : await sql`SELECT id FROM couriers WHERE status = 'approved' ORDER BY is_available DESC LIMIT 1`;
  if (courierRows.length === 0) throw new Error('NO_COURIER');
  const courierId = courierRows[0].id as string;

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const rows = await sql`
    WITH target AS (
      SELECT id, status::text AS status FROM orders WHERE order_number = ${orderNumber} LIMIT 1
    ), upd AS (
      UPDATE orders o SET status = 'courier_assigned', courier_id = ${courierId}::uuid,
             delivery_otp = ${otp}
        FROM target t WHERE o.id = t.id
      RETURNING o.id, o.order_number
    ), hist AS (
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      SELECT t.id, t.status::order_status, 'courier_assigned', 'قبل الطلب مندوب' FROM target t
      RETURNING order_id
    )
    SELECT id, order_number FROM upd`;
  if (rows.length === 0) throw new Error('NO_ORDER');

  // تكليف المندوب (delivery_assignments): لو فشل لأي سبب منكملش الطلب يفشل.
  try {
    await sql`
      INSERT INTO delivery_assignments (courier_id, order_id, assignment_type, status, responded_at)
      VALUES (${courierId}::uuid, ${rows[0].id}::uuid, 'merchant_order', 'accepted', now())`;
  } catch (_) {
    // مش بنفشل قبول الطلب لو التكليف ما اتسجلش — بنسجله في التتبع كملاحظة.
  }

  return { orderNumber: rows[0].order_number as string, status: 'courier_assigned', deliveryOtp: otp };
}

/** تسليم من غير كود: المندوب بيأكد التسليم مباشرة (اتفقنا نشيل خطوة الـOTP). */
export async function markDelivered(orderNumber: string) {
  const sql = db();
  const rows = await sql`
    WITH target AS (
      SELECT id, status::text AS status FROM orders WHERE order_number = ${orderNumber} LIMIT 1
    ), upd AS (
      UPDATE orders o SET status = 'delivered', delivered_at = now()
        FROM target t WHERE o.id = t.id AND o.status::text <> 'delivered'
      RETURNING o.id
    ), hist AS (
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      SELECT t.id, t.status::order_status, 'delivered', 'تأكيد التسليم من تطبيق المندوب (من غير كود)'
        FROM target t WHERE t.status::text <> 'delivered'
      RETURNING order_id
    )
    SELECT (SELECT count(*) FROM upd) AS updated,
           (SELECT status FROM target) AS previous_status`;
  const updated = num(rows[0].updated);
  if (updated === 0 && rows[0].previous_status !== 'delivered') throw new Error('NO_ORDER');
  return { orderNumber, status: 'delivered' };
}

/** Customer confirms delivery with the OTP shown to them. */
export async function verifyDelivery(orderNumber: string, otp: string) {
  const sql = db();
  const rows = await sql`
    WITH target AS (
      SELECT id, status::text AS status, delivery_otp FROM orders WHERE order_number = ${orderNumber} LIMIT 1
    ), upd AS (
      UPDATE orders o SET status = 'delivered', delivered_at = now()
        FROM target t WHERE o.id = t.id AND t.delivery_otp = ${otp}
      RETURNING o.id
    ), hist AS (
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      SELECT t.id, t.status::order_status, 'delivered', 'تأكيد التسليم بكود OTP' FROM target t
      RETURNING order_id
    )
    SELECT (SELECT count(*) FROM upd) AS updated`;
  if (num(rows[0].updated) === 0) throw new Error('BAD_OTP');
  return { orderNumber, status: 'delivered' };
}

export async function getOrderDetail(orderNumber: string) {
  const sql = db();
  const rows = await sql`
    SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total, o.distance_km,
           o.created_at, o.delivery_otp, o.customer_name, o.customer_phone, o.address_text,
           u.full_name AS user_name, u.phone AS user_phone,
           m.name_ar AS merchant_name, m.slug AS merchant_slug,
           z.code AS zone_code
      FROM orders o
      JOIN users u ON u.id = o.customer_id
      JOIN merchants m ON m.id = o.merchant_id
      JOIN service_zones z ON z.id = o.zone_id
     WHERE o.order_number = ${orderNumber} OR o.id::text = ${orderNumber}
     LIMIT 1`;
  if (rows.length === 0) return null;
  const o = rows[0];
  const items = await sql`
    SELECT name_snapshot, unit_price, quantity, line_total FROM order_items WHERE order_id = ${o.id}::uuid`;
  return {
    id: o.id as string,
    orderNumber: o.order_number as string,
    status: o.status as string,
    merchantName: o.merchant_name as string,
    merchantSlug: o.merchant_slug as string,
    zoneCode: o.zone_code as string,
    subtotal: num(o.subtotal),
    deliveryFee: num(o.delivery_fee),
    total: num(o.total),
    distanceKm: num(o.distance_km),
    createdAt: String(o.created_at),
    deliveryOtp: o.delivery_otp as string | null,
    customerName: (o.customer_name as string | null) ?? (o.user_name as string | null),
    customerPhone: (o.customer_phone as string | null) ?? (o.user_phone as string | null),
    address: (o.address_text as string | null) ?? null,
    items: items.map((i) => ({
      name: i.name_snapshot as string,
      unitPrice: num(i.unit_price),
      quantity: num(i.quantity),
      lineTotal: num(i.line_total),
    })),
  };
}

/* ============================ merchant products (portal) ================== */

export async function merchantProductsFor(slug: string) {
  const rows = await db()`
    SELECT p.id, p.name_ar, p.description, p.base_price, p.image_url, p.is_active,
           COALESCE(i.quantity, 0) AS stock
      FROM products p
      JOIN merchants m ON m.id = p.merchant_id
      LEFT JOIN product_variants v ON v.product_id = p.id
      LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE m.slug = ${slug}
     ORDER BY p.created_at DESC`;
  return rows.map((r) => ({
    id: r.id as string,
    nameAr: r.name_ar as string,
    description: r.description as string | null,
    price: num(r.base_price),
    imageUrl: r.image_url as string | null,
    isActive: r.is_active as boolean,
    stock: num(r.stock),
  }));
}

export async function createProduct(input: {
  merchantSlug: string;
  nameAr: string;
  price: number;
  description?: string;
  imageUrl?: string;
}) {
  const sql = db();
  const name = (input.nameAr ?? '').trim();
  const price = Number(input.price);
  if (!name) throw new Error('NO_NAME');
  if (!Number.isFinite(price) || price <= 0) throw new Error('BAD_PRICE');
  const m = await sql`SELECT id FROM merchants WHERE slug = ${input.merchantSlug} LIMIT 1`;
  if (m.length === 0) throw new Error('NO_MERCHANT');
  const rows = await sql`
    INSERT INTO products (merchant_id, name_ar, description, image_url, base_price)
    VALUES (${m[0].id}::uuid, ${name}, ${input.description ?? null}, ${input.imageUrl ?? null},
            ${price}::numeric)
    RETURNING id, name_ar, base_price, image_url, is_active`;
  const p = rows[0];
  return {
    id: p.id as string,
    nameAr: p.name_ar as string,
    price: num(p.base_price),
    imageUrl: p.image_url as string | null,
    isActive: p.is_active as boolean,
  };
}

export async function updateProduct(
  id: string,
  patch: { nameAr?: string; price?: number; imageUrl?: string; isActive?: boolean },
) {
  const rows = await db()`
    UPDATE products SET
      name_ar = COALESCE(${patch.nameAr ?? null}::text, name_ar),
      base_price = COALESCE(${patch.price ?? null}::numeric, base_price),
      image_url = COALESCE(${patch.imageUrl ?? null}::text, image_url),
      is_active = COALESCE(${patch.isActive ?? null}::boolean, is_active)
    WHERE id = ${id}::uuid
    RETURNING id, name_ar, base_price, image_url, is_active`;
  if (rows.length === 0) throw new Error('NO_PRODUCT');
  const p = rows[0];
  return {
    id: p.id as string,
    nameAr: p.name_ar as string,
    price: num(p.base_price),
    imageUrl: p.image_url as string | null,
    isActive: p.is_active as boolean,
  };
}

// ==================================================== admin: merchants =====
export async function adminMerchants(status?: string | null) {
  const rows = await db()`
    SELECT m.id, m.name_ar, m.slug, m.phone, m.status, m.is_open, m.commission_pct,
           m.rating_avg, m.rating_count, m.area, m.governorate, m.created_at,
           c.name_ar AS category_name, z.code AS zone_code,
           (SELECT count(*) FROM products p WHERE p.merchant_id = m.id) AS products_count,
           (SELECT count(*) FROM orders o WHERE o.merchant_id = m.id) AS orders_count
      FROM merchants m
      LEFT JOIN merchant_categories c ON c.id = m.category_id
      LEFT JOIN service_zones z ON z.id = m.zone_id
     WHERE (${status ?? null}::text IS NULL OR m.status = ${status ?? null}::merchant_status)
     ORDER BY (m.status = 'pending') DESC, m.created_at DESC`;
  return rows.map((r) => ({
    id: r.id as string,
    nameAr: r.name_ar as string,
    slug: r.slug as string,
    phone: r.phone as string | null,
    status: r.status as string,
    isOpen: r.is_open as boolean,
    commissionPct: num(r.commission_pct),
    rating: num(r.rating_avg),
    ratingCount: num(r.rating_count),
    area: r.area as string | null,
    governorate: r.governorate as string | null,
    categoryName: r.category_name as string | null,
    zoneCode: r.zone_code as string | null,
    productsCount: num(r.products_count),
    ordersCount: num(r.orders_count),
    createdAt: r.created_at as string,
  }));
}

export async function setMerchantStatus(id: string, status: string) {
  const rows = await db()`
    UPDATE merchants SET status = ${status}::merchant_status,
           is_open = CASE WHEN ${status} = 'active' THEN is_open ELSE false END
     WHERE id = ${id}::uuid
     RETURNING id, name_ar, status`;
  if (rows.length === 0) throw new Error('NO_MERCHANT');
  return { id: rows[0].id as string, nameAr: rows[0].name_ar as string, status: rows[0].status as string };
}

export async function setMerchantOpen(id: string, isOpen: boolean) {
  const rows = await db()`
    UPDATE merchants SET is_open = ${isOpen}::boolean WHERE id = ${id}::uuid
    RETURNING id, name_ar, is_open`;
  if (rows.length === 0) throw new Error('NO_MERCHANT');
  return { id: rows[0].id as string, isOpen: rows[0].is_open as boolean };
}


/** تحويل الاسم لعنوان لاتيني بسيط (transliteration) يصلح في الروابط. */
const AR_TO_LATIN: Record<string, string> = {
  ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh',
  د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z',
  ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w',
  ي: 'y', ى: 'a', ة: 'a', ء: '', ئ: 'e', ؤ: 'o', ' ': '-',
};

function slugify(name: string): string {
  const latin = name
    .split('')
    .map((ch) => (AR_TO_LATIN[ch] !== undefined ? AR_TO_LATIN[ch] : ch))
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return latin;
}

/** تسجيل محل جديد من البوابة: بينشئ صاحب المحل + المحل بحالة pending. */
export async function createMerchantSignup(input: {
  nameAr: string;
  ownerName: string;
  phone: string;
  categorySlug?: string;
  area?: string;
  governorate?: string;
  addressLine?: string;
  description?: string;
  lat?: number;
  lng?: number;
}) {
  const sql = db();
  const name = (input.nameAr ?? '').trim();
  const phone = (input.phone ?? '').trim();
  const owner = (input.ownerName ?? '').trim();
  if (name.length < 3) throw new Error('BAD_NAME');
  if (!/^\+?\d{8,15}$/.test(phone)) throw new Error('BAD_PHONE');

  let slug = slugify(name);
  if (!slug) slug = 'store';
  const exists = await sql`SELECT 1 FROM merchants WHERE slug = ${slug} LIMIT 1`;
  if (exists.length > 0) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;

  const cat = await sql`
    SELECT id FROM merchant_categories
     WHERE (${input.categorySlug ?? null}::text IS NOT NULL AND slug = ${input.categorySlug ?? null})
        OR (${input.categorySlug ?? null}::text IS NULL)
     ORDER BY sort_order LIMIT 1`;

  const zone = await sql`SELECT id FROM service_zones WHERE is_active ORDER BY launch_phase LIMIT 1`;

  const u = await sql`
    INSERT INTO users (phone, full_name, role, status, phone_verified_at)
    VALUES (${phone}, ${owner || name}, 'merchant', 'active', now())
    ON CONFLICT (phone) DO UPDATE SET role = 'merchant', updated_at = now()
    RETURNING id`;

  const lat = Number.isFinite(input.lat) ? (input.lat as number) : 30.0444;
  const lng = Number.isFinite(input.lng) ? (input.lng as number) : 31.2357;

  const m = await sql`
    INSERT INTO merchants (owner_user_id, category_id, name_ar, slug, phone, description,
                           address_line, area, governorate, geom, zone_id, status, is_open)
    VALUES (${u[0].id}::uuid, ${cat[0]?.id ?? null}::uuid, ${name}, ${slug}, ${phone},
            ${input.description ?? null}, ${input.addressLine ?? null}, ${input.area ?? null},
            ${input.governorate ?? 'الجيزة'},
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            ${zone[0]?.id ?? null}::uuid, 'pending', false)
    RETURNING id, name_ar, slug, status, created_at`;
  return {
    id: m[0].id as string,
    nameAr: m[0].name_ar as string,
    slug: m[0].slug as string,
    status: m[0].status as string,
    createdAt: m[0].created_at as string,
  };
}

// ===================================================== admin: couriers =====
export async function listCouriers(status?: string | null) {
  const rows = await db()`
    SELECT c.id, u.full_name, u.phone, c.status, c.is_available, c.rating_avg, c.rating_count,
           c.total_deliveries, c.national_id, c.license_number, c.approved_at, c.created_at,
           z.code AS zone_code,
           (SELECT vt.type FROM courier_vehicles vt WHERE vt.courier_id = c.id LIMIT 1) AS vehicle,
           (SELECT count(*) FROM delivery_assignments da WHERE da.courier_id = c.id) AS assignments
      FROM couriers c
      JOIN users u ON u.id = c.user_id
      LEFT JOIN service_zones z ON z.id = c.current_zone_id
     WHERE (${status ?? null}::text IS NULL OR c.status = ${status ?? null}::courier_status)
     ORDER BY (c.status = 'pending') DESC, c.total_deliveries DESC`;
  return rows.map((r) => ({
    id: r.id as string,
    fullName: r.full_name as string | null,
    phone: r.phone as string,
    status: r.status as string,
    isAvailable: r.is_available as boolean,
    rating: num(r.rating_avg),
    ratingCount: num(r.rating_count),
    totalDeliveries: num(r.total_deliveries),
    nationalId: r.national_id as string | null,
    licenseNumber: r.license_number as string | null,
    zoneCode: r.zone_code as string | null,
    vehicle: r.vehicle as string | null,
    assignments: num(r.assignments),
    approvedAt: r.approved_at as string | null,
    createdAt: r.created_at as string,
  }));
}

export async function setCourierStatus(id: string, status: string) {
  const rows = await db()`
    UPDATE couriers SET status = ${status}::courier_status,
           approved_at = CASE WHEN ${status} = 'approved' THEN now() ELSE approved_at END,
           is_available = CASE WHEN ${status} = 'approved' THEN is_available ELSE false END
     WHERE id = ${id}::uuid
     RETURNING id, status`;
  if (rows.length === 0) throw new Error('NO_COURIER');
  return { id: rows[0].id as string, status: rows[0].status as string };
}

// ==================================================== admin: shipments =====
export async function listShipments(status?: string | null) {
  const rows = await db()`
    SELECT s.id, s.shipment_number, s.status, s.parcel_description, s.parcel_size,
           s.delivery_fee, s.distance_km, s.created_at, s.delivered_at,
           u.full_name AS customer_name, u.phone AS customer_phone,
           z.code AS zone_code
      FROM personal_shipments s
      JOIN users u ON u.id = s.customer_id
      LEFT JOIN service_zones z ON z.id = s.zone_id
     WHERE (${status ?? null}::text IS NULL OR s.status = ${status ?? null}::shipment_status)
     ORDER BY s.created_at DESC LIMIT 100`;
  return rows.map((r) => ({
    id: r.id as string,
    shipmentNumber: r.shipment_number as string,
    status: r.status as string,
    parcelDescription: r.parcel_description as string | null,
    parcelSize: r.parcel_size as string,
    fee: num(r.delivery_fee),
    distanceKm: r.distance_km == null ? null : num(r.distance_km),
    customerName: r.customer_name as string | null,
    customerPhone: r.customer_phone as string,
    zoneCode: r.zone_code as string | null,
    createdAt: r.created_at as string,
    deliveredAt: r.delivered_at as string | null,
  }));
}

// =================================================== admin: complaints =====
export async function listComplaints(status?: string | null) {
  const rows = await db()`
    SELECT c.id, c.category, c.subject, c.body, c.status, c.priority, c.resolution_note,
           c.created_at, c.resolved_at,
           u.full_name AS by_name, u.phone AS by_phone,
           o.order_number
      FROM complaints c
      JOIN users u ON u.id = c.raised_by_user_id
      LEFT JOIN orders o ON o.id = c.order_id
     WHERE (${status ?? null}::text IS NULL OR c.status = ${status ?? null}::complaint_status)
     ORDER BY (c.status = 'open') DESC, c.priority ASC, c.created_at DESC LIMIT 100`;
  return rows.map((r) => ({
    id: r.id as string,
    category: r.category as string,
    subject: r.subject as string,
    body: r.body as string,
    status: r.status as string,
    priority: num(r.priority),
    resolutionNote: r.resolution_note as string | null,
    byName: r.by_name as string | null,
    byPhone: r.by_phone as string,
    orderNumber: r.order_number as string | null,
    createdAt: r.created_at as string,
    resolvedAt: r.resolved_at as string | null,
  }));
}

export async function setComplaintStatus(id: string, status: string, note?: string) {
  const rows = await db()`
    UPDATE complaints SET status = ${status}::complaint_status,
           resolution_note = COALESCE(${note ?? null}::text, resolution_note),
           resolved_at = CASE WHEN ${status} IN ('resolved','rejected') THEN now() ELSE NULL END
     WHERE id = ${id}::uuid
     RETURNING id, status`;
  if (rows.length === 0) throw new Error('NO_COMPLAINT');
  return { id: rows[0].id as string, status: rows[0].status as string };
}

// ======================================================== admin: users =====
export async function listUsers(role?: string | null) {
  const rows = await db()`
    SELECT u.id, u.full_name, u.phone, u.email, u.role, u.status, u.created_at, u.last_login_at,
           (SELECT count(*) FROM orders o WHERE o.customer_id = u.id) AS orders_count
      FROM users u
     WHERE u.deleted_at IS NULL
       AND (${role ?? null}::text IS NULL OR u.role = ${role ?? null}::user_role)
     ORDER BY u.created_at DESC LIMIT 200`;
  return rows.map((r) => ({
    id: r.id as string,
    fullName: r.full_name as string | null,
    phone: r.phone as string,
    email: r.email as string | null,
    role: r.role as string,
    status: r.status as string,
    ordersCount: num(r.orders_count),
    createdAt: r.created_at as string,
    lastLoginAt: r.last_login_at as string | null,
  }));
}

export async function setUserRole(id: string, role: string) {
  const rows = await db()`
    UPDATE users SET role = ${role}::user_role WHERE id = ${id}::uuid RETURNING id, role`;
  if (rows.length === 0) throw new Error('NO_USER');
  return { id: rows[0].id as string, role: rows[0].role as string };
}

export async function setUserStatus(id: string, status: string) {
  const rows = await db()`
    UPDATE users SET status = ${status}::account_status WHERE id = ${id}::uuid RETURNING id, status`;
  if (rows.length === 0) throw new Error('NO_USER');
  return { id: rows[0].id as string, status: rows[0].status as string };
}

// ====================================================== admin: reports =====
export async function reportSummary() {
  const sql = db();
  const byStatus = await sql`
    SELECT status::text AS status, count(*) AS n, COALESCE(sum(total),0) AS gmv
      FROM orders GROUP BY status ORDER BY n DESC`;
  const byZone = await sql`
    SELECT z.code, z.name_ar,
           count(o.id) AS orders,
           COALESCE(sum(o.total),0) AS gmv,
           COALESCE(avg(o.total),0) AS avg_order
      FROM service_zones z
      LEFT JOIN orders o ON o.zone_id = z.id
     GROUP BY z.code, z.name_ar, z.launch_phase ORDER BY z.launch_phase`;
  const topMerchants = await sql`
    SELECT m.name_ar, m.slug, count(o.id) AS orders, COALESCE(sum(o.total),0) AS gmv
      FROM merchants m LEFT JOIN orders o ON o.merchant_id = m.id
     GROUP BY m.id, m.name_ar, m.slug ORDER BY gmv DESC LIMIT 5`;
  const couriers = await sql`
    SELECT u.full_name, c.status, c.total_deliveries, c.rating_avg
      FROM couriers c JOIN users u ON u.id = c.user_id
     ORDER BY c.total_deliveries DESC LIMIT 5`;
  const totals = await sql`
    SELECT
      (SELECT count(*) FROM orders) AS orders_total,
      (SELECT COALESCE(sum(total),0) FROM orders WHERE status = 'delivered') AS delivered_gmv,
      (SELECT count(*) FROM orders WHERE status = 'delivered') AS delivered_count,
      (SELECT count(*) FROM orders WHERE status IN ('cancelled_by_customer','cancelled_by_merchant','cancelled_by_admin')) AS cancelled_count,
      (SELECT count(*) FROM merchants WHERE status = 'active') AS active_merchants,
      (SELECT count(*) FROM merchants WHERE status = 'pending') AS pending_merchants,
      (SELECT count(*) FROM couriers WHERE status = 'approved') AS approved_couriers,
      (SELECT count(*) FROM complaints WHERE status = 'open') AS open_complaints,
      (SELECT COALESCE(sum(amount),0) FROM commissions) AS commission_total`;
  const t = totals[0];
  return {
    totals: {
      ordersTotal: num(t.orders_total),
      deliveredCount: num(t.delivered_count),
      deliveredGmv: num(t.delivered_gmv),
      cancelledCount: num(t.cancelled_count),
      activeMerchants: num(t.active_merchants),
      pendingMerchants: num(t.pending_merchants),
      approvedCouriers: num(t.approved_couriers),
      openComplaints: num(t.open_complaints),
      commissionTotal: num(t.commission_total),
    },
    byStatus: byStatus.map((r) => ({ status: r.status as string, count: num(r.n), gmv: num(r.gmv) })),
    byZone: byZone.map((r) => ({
      code: r.code as string,
      nameAr: r.name_ar as string,
      orders: num(r.orders),
      gmv: num(r.gmv),
      avgOrder: num(r.avg_order),
    })),
    topMerchants: topMerchants.map((r) => ({
      nameAr: r.name_ar as string,
      slug: r.slug as string,
      orders: num(r.orders),
      gmv: num(r.gmv),
    })),
    couriers: couriers.map((r) => ({
      fullName: r.full_name as string | null,
      status: r.status as string,
      totalDeliveries: num(r.total_deliveries),
      rating: num(r.rating_avg),
    })),
  };
}

// ==================================================== customer: tracking =====
/** بيانات تتبع الطلب: موقع المحل، آخر موقع معروف للمندوب، وسجل الحالات. */
export async function getOrderTracking(orderNumber: string) {
  const sql = db();
  const rows = await sql`
    SELECT o.order_number, o.status, o.total, o.delivery_fee,
           m.name_ar AS merchant_name, m.phone AS merchant_phone,
           ST_Y(m.geom::geometry) AS merchant_lat, ST_X(m.geom::geometry) AS merchant_lng,
           u.full_name AS courier_name, u.phone AS courier_phone,
           cl.lat AS courier_lat, cl.lng AS courier_lng, cl.recorded_at AS courier_at
      FROM orders o
      JOIN merchants m ON m.id = o.merchant_id
      LEFT JOIN delivery_assignments da ON da.order_id = o.id
      LEFT JOIN couriers c ON c.id = da.courier_id
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN LATERAL (
        SELECT ST_Y(l.geom::geometry) AS lat, ST_X(l.geom::geometry) AS lng, l.recorded_at
          FROM courier_locations l
         WHERE l.courier_id = c.id
         ORDER BY l.recorded_at DESC LIMIT 1
      ) cl ON true
     WHERE o.order_number = ${orderNumber}
     LIMIT 1`;
  if (rows.length === 0) throw new Error('NO_ORDER');
  const r = rows[0];
  const hist = await sql`
    SELECT h.to_status AS status, h.created_at, h.note
      FROM order_status_history h
      JOIN orders o ON o.id = h.order_id
     WHERE o.order_number = ${orderNumber}
     ORDER BY h.created_at ASC`;
  return {
    orderNumber: r.order_number as string,
    status: r.status as string,
    total: num(r.total),
    deliveryFee: num(r.delivery_fee),
    merchant: {
      name: r.merchant_name as string,
      phone: r.merchant_phone as string | null,
      lat: num(r.merchant_lat),
      lng: num(r.merchant_lng),
    },
    courier: r.courier_name
      ? {
          name: r.courier_name as string,
          phone: r.courier_phone as string,
          lat: r.courier_lat == null ? null : num(r.courier_lat),
          lng: r.courier_lng == null ? null : num(r.courier_lng),
          locatedAt: (r.courier_at as string) ?? null,
        }
      : null,
    history: hist.map((h) => ({
      status: h.status as string,
      at: h.created_at as string,
      note: h.note as string | null,
    })),
  };
}

// ==================================================== courier: location =====
/** تسجيل موقع المندوب (بيستخدمه تطبيق المندوب عشان العميل يشوفه على الخريطة). */
export async function reportCourierLocation(input: {
  courierPhone: string;
  lat: number;
  lng: number;
  accuracyM?: number;
}) {
  const sql = db();
  const rows = await sql`
    SELECT c.id FROM couriers c JOIN users u ON u.id = c.user_id
     WHERE u.phone = ${input.courierPhone} LIMIT 1`;
  if (rows.length === 0) throw new Error('NO_COURIER');
  const courierId = rows[0].id as string;
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('BAD_POINT');
  }
  // ربط الموقع بالطلب النشط (لو فيه) عشان يبان في تتبع العميل.
  const active = await sql`
    SELECT da.id AS assignment_id, o.order_number
      FROM delivery_assignments da
      JOIN orders o ON o.id = da.order_id
     WHERE da.courier_id = ${courierId}::uuid
       AND da.status IN ('accepted', 'picked_up')
       AND o.status IN ('courier_assigned', 'picked_up')
     ORDER BY da.created_at DESC LIMIT 1`;

  await sql`
    INSERT INTO courier_locations (courier_id, delivery_assignment_id, geom, accuracy_m, recorded_at)
    VALUES (${courierId}::uuid, ${active[0]?.assignment_id ?? null}::uuid,
            ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
            ${input.accuracyM ?? null}, now())`;
  return {
    courierId,
    lat,
    lng,
    orderNumber: (active[0]?.order_number as string) ?? null,
    recordedAt: new Date().toISOString(),
  };
}
