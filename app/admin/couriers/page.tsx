import { listCouriers } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { ActionButtons } from '@/components/ActionButtons';
import { num } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار الموافقة', cls: 'wait' },
  approved: { label: 'معتمد', cls: 'ok' },
  suspended: { label: 'موقوف', cls: 'off' },
  rejected: { label: 'مرفوض', cls: 'off' },
};
const VEHICLE: Record<string, string> = {
  motorcycle: 'موتوسيكل', car: 'عربية', bicycle: 'عجلة', van: 'فان', on_foot: 'ماشي',
};

export default async function CouriersPage() {
  let rows: Awaited<ReturnType<typeof listCouriers>> = [];
  let error: string | null = null;
  try {
    rows = await listCouriers();
  } catch (e) {
    error = (e as Error).message;
  }
  const approved = rows.filter((r) => r.status === 'approved').length;
  const online = rows.filter((r) => r.isAvailable).length;

  return (
    <AdminShell
      title="المناديب"
      subtitle={`${num(rows.length)} مندوب — ${num(approved)} معتمد، ${num(online)} متاح دلوقتي`}
      active="/admin/couriers"
    >
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}
      <div className="card">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#6b7a76', textAlign: 'right', fontSize: 12 }}>
              <th style={{ padding: '6px 8px' }}>المندوب</th>
              <th style={{ padding: '6px 8px' }}>التليفون</th>
              <th style={{ padding: '6px 8px' }}>المركبة</th>
              <th style={{ padding: '6px 8px' }}>المنطقة</th>
              <th style={{ padding: '6px 8px' }}>تسليمات</th>
              <th style={{ padding: '6px 8px' }}>التقييم</th>
              <th style={{ padding: '6px 8px' }}>الحالة</th>
              <th style={{ padding: '6px 8px' }}>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} style={{ borderTop: '1px solid #eef2f0' }}>
                <td style={{ padding: '8px' }}>
                  <div style={{ fontWeight: 700 }}>{c.fullName ?? 'بدون اسم'}</div>
                  <div style={{ fontSize: 11, color: '#6b7a76' }}>
                    {c.nationalId ? `قومي ${c.nationalId}` : 'مفيش رقم قومي'} · {c.assignments} تكليف
                  </div>
                </td>
                <td style={{ padding: '8px', direction: 'ltr', textAlign: 'right' }} className="num">{c.phone}</td>
                <td style={{ padding: '8px' }}>{c.vehicle ? VEHICLE[c.vehicle] ?? c.vehicle : '—'}</td>
                <td style={{ padding: '8px' }}>{c.zoneCode ?? '—'}</td>
                <td style={{ padding: '8px' }} className="num">{num(c.totalDeliveries)}</td>
                <td style={{ padding: '8px' }} className="num">{c.rating ? `${c.rating} ★` : '—'}</td>
                <td style={{ padding: '8px' }}>
                  <span className={`badge ${STATUS[c.status]?.cls ?? 'off'}`}>{STATUS[c.status]?.label ?? c.status}</span>
                  {c.isAvailable && <span className="badge run" style={{ marginInlineStart: 4 }}>متاح</span>}
                </td>
                <td style={{ padding: '8px' }}>
                  <ActionButtons
                    url={`/api/v1/admin/couriers/${c.id}`}
                    options={[
                      ...(c.status !== 'approved' ? [{ label: 'اعتماد', body: { status: 'approved' }, tone: 'primary' as const }] : []),
                      ...(c.status === 'approved' ? [{ label: 'إيقاف', body: { status: 'suspended' }, tone: 'danger' as const }] : []),
                      ...(c.status === 'pending' ? [{ label: 'رفض', body: { status: 'rejected' }, tone: 'danger' as const }] : []),
                    ]}
                  />
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr><td colSpan={8} style={{ padding: 16, color: '#6b7a76' }}>مفيش مناديب مسجلين.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
