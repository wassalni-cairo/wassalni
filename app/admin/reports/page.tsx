import { reportSummary } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { egp, num } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const STATUS_AR: Record<string, string> = {
  placed: 'جديد', merchant_accepted: 'قبله المحل', merchant_rejected: 'رفضه المحل',
  preparing: 'قيد التجهيز', ready_for_pickup: 'جاهز', courier_assigned: 'مع مندوب',
  picked_up: 'اتسلم', delivered: 'اتسلم للعميل', cancelled_by_customer: 'ملغي (عميل)',
  cancelled_by_merchant: 'ملغي (محل)', cancelled_by_admin: 'ملغي (إدارة)', refunded: 'مسترجع',
};

export default async function ReportsPage() {
  let r: Awaited<ReturnType<typeof reportSummary>> | null = null;
  let error: string | null = null;
  try {
    r = await reportSummary();
  } catch (e) {
    error = (e as Error).message;
  }

  return (
    <AdminShell title="التقارير" subtitle="أرقام حقيقية من قاعدة البيانات" active="/admin/reports">
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}
      {r && (
        <>
          <div className="kpis">
            <div className="kpi"><div className="kpi-label">إجمالي الطلبات</div><div className="kpi-value">{num(r.totals.ordersTotal)}</div></div>
            <div className="kpi"><div className="kpi-label">طلبات اتسلمت</div><div className="kpi-value">{num(r.totals.deliveredCount)}</div></div>
            <div className="kpi"><div className="kpi-label">قيمة الطلبات المسلّمة</div><div className="kpi-value">{egp(r.totals.deliveredGmv)}</div></div>
            <div className="kpi"><div className="kpi-label">عمولات مستحقة</div><div className="kpi-value">{egp(r.totals.commissionTotal)}</div></div>
            <div className="kpi"><div className="kpi-label">محلات نشطة / معلّقة</div><div className="kpi-value">{num(r.totals.activeMerchants)} <small>/ {num(r.totals.pendingMerchants)}</small></div></div>
            <div className="kpi"><div className="kpi-label">مناديب معتمدين</div><div className="kpi-value">{num(r.totals.approvedCouriers)}</div></div>
            <div className="kpi"><div className="kpi-label">شكاوى مفتوحة</div><div className="kpi-value">{num(r.totals.openComplaints)}</div></div>
            <div className="kpi"><div className="kpi-label">طلبات ملغية</div><div className="kpi-value">{num(r.totals.cancelledCount)}</div></div>
          </div>

          <div className="grid">
            <div className="card">
              <h2>الطلبات حسب الحالة</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {r.byStatus.map((s) => (
                    <tr key={s.status} style={{ borderTop: '1px solid #eef2f0' }}>
                      <td style={{ padding: '7px 4px' }}>{STATUS_AR[s.status] ?? s.status}</td>
                      <td style={{ padding: '7px 4px' }} className="num">{num(s.count)}</td>
                      <td style={{ padding: '7px 4px', color: '#6b7a76' }} className="num">{egp(s.gmv)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2>أداء المناطق</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {r.byZone.map((z) => (
                    <tr key={z.code} style={{ borderTop: '1px solid #eef2f0' }}>
                      <td style={{ padding: '7px 4px' }}>{z.nameAr}</td>
                      <td style={{ padding: '7px 4px' }} className="num">{num(z.orders)} طلب</td>
                      <td style={{ padding: '7px 4px', color: '#6b7a76' }} className="num">{egp(z.gmv)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2>أعلى المحلات</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {r.topMerchants.map((m) => (
                    <tr key={m.slug} style={{ borderTop: '1px solid #eef2f0' }}>
                      <td style={{ padding: '7px 4px' }}>{m.nameAr}</td>
                      <td style={{ padding: '7px 4px' }} className="num">{num(m.orders)}</td>
                      <td style={{ padding: '7px 4px', color: '#6b7a76' }} className="num">{egp(m.gmv)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2>أداء المناديب</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {r.couriers.map((c, i) => (
                    <tr key={i} style={{ borderTop: '1px solid #eef2f0' }}>
                      <td style={{ padding: '7px 4px' }}>{c.fullName ?? '—'}</td>
                      <td style={{ padding: '7px 4px' }} className="num">{num(c.totalDeliveries)} تسليم</td>
                      <td style={{ padding: '7px 4px', color: '#6b7a76' }} className="num">{c.rating || '—'} ★</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}
