import { listShipments } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { egp, when, num } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, { label: string; cls: string }> = {
  placed: { label: 'جديد', cls: 'wait' },
  courier_assigned: { label: 'مع مندوب', cls: 'run' },
  picked_up: { label: 'اتشال', cls: 'run' },
  in_transit: { label: 'في الطريق', cls: 'run' },
  delivered: { label: 'اتسلم', cls: 'done' },
  cancelled: { label: 'ملغي', cls: 'off' },
  failed: { label: 'فشل', cls: 'off' },
};
const SIZE: Record<string, string> = {
  document: 'ورق', small: 'صغير', medium: 'متوسط', large: 'كبير',
};

export default async function ShipmentsPage() {
  let rows: Awaited<ReturnType<typeof listShipments>> = [];
  let error: string | null = null;
  try {
    rows = await listShipments();
  } catch (e) {
    error = (e as Error).message;
  }
  const total = rows.reduce((s, r) => s + r.fee, 0);

  return (
    <AdminShell
      title="الشحنات"
      subtitle={`${num(rows.length)} شحنة — إجمالي رسوم ${egp(total)}`}
      active="/admin/shipments"
    >
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}
      <div className="card">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#6b7a76', textAlign: 'right', fontSize: 12 }}>
              <th style={{ padding: '6px 8px' }}>رقم الشحنة</th>
              <th style={{ padding: '6px 8px' }}>العميل</th>
              <th style={{ padding: '6px 8px' }}>الوصف</th>
              <th style={{ padding: '6px 8px' }}>الحجم</th>
              <th style={{ padding: '6px 8px' }}>المسافة</th>
              <th style={{ padding: '6px 8px' }}>الرسوم</th>
              <th style={{ padding: '6px 8px' }}>التاريخ</th>
              <th style={{ padding: '6px 8px' }}>الحالة</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #eef2f0' }}>
                <td style={{ padding: '8px', fontWeight: 700 }} className="num">{s.shipmentNumber}</td>
                <td style={{ padding: '8px' }}>
                  <div>{s.customerName ?? '—'}</div>
                  <div style={{ fontSize: 11, color: '#6b7a76', direction: 'ltr', textAlign: 'right' }}>{s.customerPhone}</div>
                </td>
                <td style={{ padding: '8px' }}>{s.parcelDescription ?? '—'}</td>
                <td style={{ padding: '8px' }}>{SIZE[s.parcelSize] ?? s.parcelSize}</td>
                <td style={{ padding: '8px' }} className="num">{s.distanceKm ? `${s.distanceKm} كم` : '—'}</td>
                <td style={{ padding: '8px' }} className="num">{egp(s.fee)}</td>
                <td style={{ padding: '8px' }} className="num">{when(s.createdAt)}</td>
                <td style={{ padding: '8px' }}>
                  <span className={`badge ${STATUS[s.status]?.cls ?? 'off'}`}>{STATUS[s.status]?.label ?? s.status}</span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr><td colSpan={8} style={{ padding: 16, color: '#6b7a76' }}>مفيش شحنات لسه.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
