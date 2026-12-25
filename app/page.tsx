export const dynamic = 'force-dynamic';

export const revalidate = 0;

import { cookies } from 'next/headers';

import { listZones as dbListZones, listOrders as dbListOrders, stats as dbStats } from '@/lib/db';

type Stats = {
  activeOrders: number; deliveredOrders: number; totalOrders: number; gmv: number;
  merchants: number; couriersOnline: number; activeZones: number; currency: string;
};
type Zone = {
  code: string; nameAr: string; governorate: string; isActive: boolean; launchPhase: number;
  baseFee: number; perKmFee: number; minFee: number; maxFee: number; courierSharePct: number; targetCouriers: number;
};
type Order = {
  orderNumber: string; customerName: string; customerPhone?: string | null; address?: string | null;
  merchantSlug: string; zoneCode: string;
  status: string; total: number; deliveryFee: number; createdAt: string;
};

const FALLBACK: { stats: Stats; zones: Zone[]; orders: Order[] } = {
  stats: { activeOrders: 2, deliveredOrders: 1, totalOrders: 3, gmv: 284.75, merchants: 2, couriersOnline: 2, activeZones: 3, currency: 'EGP' },
  zones: [
    { code: 'Z1_MAADI', nameAr: 'المقطم والمعادي', governorate: 'القاهرة', isActive: true, launchPhase: 1, baseFee: 15, perKmFee: 5, minFee: 15, maxFee: 120, courierSharePct: 80, targetCouriers: 25 },
    { code: 'Z2_NASRCITY', nameAr: 'مدينة نصر ومصر الجديدة ووسط البلد', governorate: 'القاهرة', isActive: true, launchPhase: 2, baseFee: 18, perKmFee: 5.5, minFee: 18, maxFee: 140, courierSharePct: 78, targetCouriers: 40 },
    { code: 'Z3_HARAM', nameAr: 'الهرم وفيصل', governorate: 'الجيزة', isActive: true, launchPhase: 3, baseFee: 15, perKmFee: 5, minFee: 15, maxFee: 130, courierSharePct: 80, targetCouriers: 25 },
    { code: 'Z4_GIZA_WEST', nameAr: 'الدقي والمهندسين و6 أكتوبر والشيخ زايد', governorate: 'الجيزة', isActive: false, launchPhase: 4, baseFee: 20, perKmFee: 6, minFee: 20, maxFee: 160, courierSharePct: 75, targetCouriers: 40 },
  ],
  orders: [
    { orderNumber: 'ORD-1003', customerName: 'عميل تجريبي', merchantSlug: 'nour-market', zoneCode: 'Z1_MAADI', status: 'courier_assigned', total: 145.5, deliveryFee: 25.5, createdAt: '2026-12-25T16:35:00+02:00' },
    { orderNumber: 'ORD-1001', customerName: 'عميل تجريبي', merchantSlug: 'nour-market', zoneCode: 'Z1_MAADI', status: 'preparing', total: 79.25, deliveryFee: 18.75, createdAt: '2026-12-25T14:10:00+02:00' },
    { orderNumber: 'ORD-1002', customerName: 'عميل تجريبي', merchantSlug: 'shifa-pharmacy', zoneCode: 'Z1_MAADI', status: 'delivered', total: 60, deliveryFee: 15, createdAt: '2026-12-24T20:02:00+02:00' },
  ],
};

const STATUS_AR: Record<string, { label: string; cls: string }> = {
  placed: { label: 'جديد', cls: 'wait' },
  merchant_accepted: { label: 'قبله المحل', cls: 'run' },
  preparing: { label: 'قيد التجهيز', cls: 'run' },
  ready_for_pickup: { label: 'جاهز للاستلام', cls: 'run' },
  courier_assigned: { label: 'مع مندوب', cls: 'run' },
  picked_up: { label: 'اتسلم من المحل', cls: 'run' },
  delivered: { label: 'تم التسليم', cls: 'done' },
  cancelled_by_customer: { label: 'ملغي (العميل)', cls: 'off' },
  cancelled_by_merchant: { label: 'ملغي (المحل)', cls: 'off' },
  cancelled_by_admin: { label: 'ملغي (الإدارة)', cls: 'off' },
  refunded: { label: 'مسترجع', cls: 'off' },
};

/**
 * The dashboard reads straight from Postgres through lib/db.ts.
 * Calling our own HTTP routes from a server component would add a hop (and a
 * self-request loop on Workers), so it uses the same functions the route
 * handlers use.
 */
async function loadData(): Promise<{ stats: Stats; zones: Zone[]; orders: Order[]; live: boolean }> {
  if (!process.env.DATABASE_URL) {
    return { ...FALLBACK, live: false };
  }
  try {
    const [s, z, o] = await Promise.all([dbStats(), dbListZones(false), dbListOrders()]);
    return { stats: s, zones: z, orders: o, live: true };
  } catch {
    return { ...FALLBACK, live: false };
  }
}

const egp = (n: number) =>
  new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

// Manual formatting keeps Latin digits and avoids bidi mangling inside RTL tables.
const clock = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default async function DashboardPage() {
  const { stats, zones, orders, live } = await loadData();
  const jar = await cookies();
  const rawUser = jar.get('wassalni_user')?.value;
  const who = rawUser ? decodeURIComponent(rawUser).split('|') : [];
  const roleAr = who[2] === 'owner' ? 'المالك — كل الصلاحيات' : who[2] === 'admin' ? 'مدير — كل الصلاحيات' : '';
  const phases = [...zones].sort((a, b) => a.launchPhase - b.launchPhase);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">و</div>
          <div>
            <div className="brand-name">وصلني</div>
            <div className="brand-tag">من باب المحل لبابك</div>
            {who[0] ? (
              <div style={{ fontSize: 10.5, color: '#9fb3ad', marginTop: 4 }}>
                {who[0]} — {roleAr}
              </div>
            ) : null}
          </div>
        </div>
        <nav className="nav">
          <a className="active" href="#">نظرة عامة</a>
          <a className="soon" href="#">الطلبات</a>
          <a className="soon" href="#">شحنات الأفراد</a>
          <a className="soon" href="#">المحلات</a>
          <a className="soon" href="#">المناديب</a>
          <a className="soon" href="#">المناطق والأسعار</a>
          <a className="soon" href="#">الشكاوى</a>
          <a className="soon" href="#">التقارير</a>
          <a className="soon" href="#">الصلاحيات</a>
        </nav>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h1 className="page-title">نظرة عامة</h1>
            <p className="page-sub">القاهرة والجيزة — نسخة تجريبية (MVP)</p>
          </div>
          <div className={`chip ${live ? '' : 'warn'}`}>
            {live ? 'متصل بالخادم' : 'بيانات تجريبية — الخادم غير متاح'}
          </div>
        </div>

        <section className="kpis">
          <div className="kpi">
            <div className="kpi-label">طلبات نشطة</div>
            <div className="kpi-value num">{stats.activeOrders}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">طلبات مكتملة</div>
            <div className="kpi-value num">{stats.deliveredOrders}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">إجمالي المبيعات</div>
            <div className="kpi-value num">{egp(stats.gmv)} <small>ج.م</small></div>
          </div>
          <div className="kpi">
            <div className="kpi-label">محلات مسجلة</div>
            <div className="kpi-value num">{stats.merchants}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">مناديب متاحين</div>
            <div className="kpi-value num">{stats.couriersOnline}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">مناطق مفعّلة</div>
            <div className="kpi-value num">{stats.activeZones} <small>من {zones.length}</small></div>
          </div>
        </section>

        <div className="grid">
          <div>
            <div className="card">
              <div className="card-head">
                <h2>آخر الطلبات</h2>
                <span>{orders.length} طلب</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>رقم الطلب</th>
                    <th>العميل</th>
                    <th>المحل</th>
                    <th className="col-hide-sm">المنطقة</th>
                    <th>الإجمالي</th>
                    <th>الحالة</th>
                    <th className="col-hide-sm">الوقت</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => {
                    const s = STATUS_AR[o.status] ?? { label: o.status, cls: 'off' };
                    return (
                      <tr key={o.orderNumber}>
                        <td className="num nowrap">{o.orderNumber}</td>
                        <td>
                          <div>{o.customerName}</div>
                          {o.customerPhone ? (
                            <div className="num" style={{ fontSize: 11, color: '#6b7a76' }} dir="ltr">
                              {o.customerPhone}
                            </div>
                          ) : null}
                          {o.address ? (
                            <div style={{ fontSize: 11, color: '#9fb3ad' }}>{o.address}</div>
                          ) : null}
                        </td>
                        <td>{o.merchantSlug === 'nour-market' ? 'سوبر ماركت النور' : 'صيدلية الشفاء'}</td>
                        <td className="col-hide-sm">{zones.find((z) => z.code === o.zoneCode)?.nameAr ?? o.zoneCode}</td>
                        <td className="num">{egp(o.total)} ج.م</td>
                        <td><span className={`badge ${s.cls}`}>{s.label}</span></td>
                        <td className="num col-hide-sm">{clock(o.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>المناطق والأسعار</h2>
                <span>تُعدَّل من لوحة الإدارة</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th className="col-hide-sm">المنطقة</th>
                    <th>المحافظة</th>
                    <th>أساسي</th>
                    <th>لكل كم</th>
                    <th>نصيب المندوب</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {zones.map((z) => (
                    <tr key={z.code}>
                      <td>{z.nameAr}</td>
                      <td>{z.governorate}</td>
                      <td className="num">{z.baseFee}</td>
                      <td className="num">{z.perKmFee}</td>
                      <td className="num">{z.courierSharePct}%</td>
                      <td>
                        <span className={`badge ${z.isActive ? 'ok' : 'off'}`}>
                          {z.isActive ? 'مفعّلة' : 'مقفولة'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="card">
              <div className="card-head">
                <h2>مراحل الإطلاق</h2>
                <span>٤ مراحل</span>
              </div>
              <div className="phases">
                {phases.map((z) => (
                  <div className="phase" key={z.code}>
                    <div className="phase-num">{z.launchPhase}</div>
                    <div>
                      <div className="phase-name">{z.nameAr}</div>
                      <div className="phase-meta">
                        {z.governorate} • {z.targetCouriers} مندوب مستهدف • {z.isActive ? 'شغالة' : 'لسه مقفولة'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="note">
                حدود المناطق في البيانات التجريبية دوائر تقريبية. الحدود الحقيقية تُرسم على الخريطة
                من محرر المناطق، والمراحل تتغير من الإدارة من غير تحديث التطبيق.
              </p>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>حالة النظام</h2>
              </div>
              <table>
                <tbody>
                  <tr><td>الخادم (API)</td><td>{live ? 'شغال' : 'مش متاح'}</td></tr>
                  <tr><td>قاعدة البيانات</td><td>{live ? 'Postgres + PostGIS — متصلة' : 'غير معروفة (بيانات تجريبية)'}</td></tr>
                  <tr><td>الدفع</td><td>نقدي عند الاستلام</td></tr>
                  <tr><td>الخرائط</td><td>OpenStreetMap (لسه مش موصول)</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <p className="footer">
          نسخة MVP — بيانات تجريبية. الأرقام مش حقيقية ومفيش أي عميل أو محل فعلي في النظام.
        </p>
      </main>
    </div>
  );
}
