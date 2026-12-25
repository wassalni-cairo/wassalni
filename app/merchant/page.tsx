import { listOrders, listMerchants } from '@/lib/db';
import { OrderActions } from './OrderActions';

export const dynamic = 'force-dynamic';

const STATUS_AR: Record<string, { label: string; cls: string }> = {
  placed: { label: 'جديد', cls: 'wait' },
  merchant_accepted: { label: 'مقبول', cls: 'run' },
  preparing: { label: 'قيد التجهيز', cls: 'run' },
  ready_for_pickup: { label: 'جاهز للاستلام', cls: 'run' },
  courier_assigned: { label: 'مع مندوب', cls: 'run' },
  picked_up: { label: 'استلمه المندوب', cls: 'run' },
  delivered: { label: 'تم التسليم', cls: 'done' },
  merchant_rejected: { label: 'مرفوض', cls: 'off' },
  cancelled_by_customer: { label: 'ملغي (العميل)', cls: 'off' },
  cancelled_by_merchant: { label: 'ملغي (المحل)', cls: 'off' },
  cancelled_by_admin: { label: 'ملغي (الإدارة)', cls: 'off' },
};

const egp = (n: number) =>
  new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const clock = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default async function MerchantPage({
  searchParams,
}: {
  searchParams?: Promise<{ merchant?: string }>;
}) {
  const slug = (await searchParams)?.merchant ?? 'nour-market';
  let orders: Awaited<ReturnType<typeof listOrders>> = [];
  let merchants: Awaited<ReturnType<typeof listMerchants>> = [];
  let live = false;
  try {
    [orders, merchants] = await Promise.all([listOrders(), listMerchants()]);
    live = true;
  } catch {
    live = false;
  }

  // بوابة المحل بتعرض طلبات محل واحد بس (تجربة: نختار المحل من الرابط).
  const mine = orders.filter((o) => o.merchantSlug === slug);
  const open = mine.filter((o) => ['placed', 'merchant_accepted', 'preparing'].includes(o.status));
  const sales = mine.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.subtotal, 0);
  const commission = Math.round(sales * 0.1 * 100) / 100;
  const merchant = merchants.find((m) => m.slug === slug) ?? merchants[0];
  const merchantName = merchant?.nameAr ?? slug;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">و</div>
          <div>
            <div className="brand-name">وصلني</div>
            <div className="brand-tag">بوابة المحلات</div>
          </div>
        </div>
        <nav className="nav">
          <a className="active" href="/merchant">الطلبات</a>
          <a className="soon" href="#">المنتجات</a>
          <a className="soon" href="#">المستحقات</a>
          <a href="/">لوحة الإدارة</a>
        </nav>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h1 className="page-title">{merchantName}</h1>
            <p className="page-sub">بوابة المحل — الطلبات الجديدة والتجهيز</p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {merchants.map((m) => (
              <a key={m.slug} href={`/merchant?merchant=${m.slug}`} className={`chip ${m.slug === slug ? '' : 'warn'}`}>
                {m.nameAr}
              </a>
            ))}
            <div className={`chip ${live ? '' : 'warn'}`}>{live ? 'متصل بالخادم' : 'تعذر الاتصال'}</div>
          </div>
        </div>

        <section className="kpis">
          <div className="kpi">
            <div className="kpi-label">طلبات محتاجة إجراء</div>
            <div className="kpi-value num">{open.length}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">إجمالي الطلبات</div>
            <div className="kpi-value num">{mine.length}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">مبيعات مكتملة</div>
            <div className="kpi-value num">{egp(sales)} <small>ج.م</small></div>
          </div>
          <div className="kpi">
            <div className="kpi-label">عمولة المنصة (١٠٪)</div>
            <div className="kpi-value num">{egp(commission)} <small>ج.م</small></div>
          </div>
        </section>

        <div className="card">
          <div className="card-head">
            <h2>الطلبات</h2>
            <span>{mine.length} طلب</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>العميل</th>
                <th>المنطقة</th>
                <th>الإجمالي</th>
                <th>الحالة</th>
                <th>الوقت</th>
                <th>إجراء</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((o) => {
                const s = STATUS_AR[o.status] ?? { label: o.status, cls: 'off' };
                return (
                  <tr key={o.orderNumber}>
                    <td className="num nowrap">{o.orderNumber}</td>
                    <td>{o.customerName}</td>
                    <td>{o.zoneCode}</td>
                    <td className="num">{egp(o.total)} ج.م</td>
                    <td><span className={`badge ${s.cls}`}>{s.label}</span></td>
                    <td className="num">{clock(o.createdAt)}</td>
                    <td><OrderActions orderNumber={o.orderNumber} status={o.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!live && <p className="note">تعذر قراءة الطلبات من قاعدة البيانات دلوقتي.</p>}
        </div>

        <p className="footer">بوابة المحلات — نسخة تجريبية. العمولة محسوبة ١٠٪ من قيمة المنتجات.</p>
      </main>
    </div>
  );
}
