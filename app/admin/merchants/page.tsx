import { adminMerchants } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { ActionButtons } from '@/components/ActionButtons';
import { when, num } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار الموافقة', cls: 'wait' },
  active: { label: 'نشط', cls: 'ok' },
  suspended: { label: 'موقوف', cls: 'off' },
  closed: { label: 'مقفول', cls: 'off' },
};

export default async function MerchantsPage() {
  let rows: Awaited<ReturnType<typeof adminMerchants>> = [];
  let error: string | null = null;
  try {
    rows = await adminMerchants();
  } catch (e) {
    error = (e as Error).message;
  }
  const pending = rows.filter((r) => r.status === 'pending').length;

  return (
    <AdminShell
      title="المحلات"
      subtitle={`${num(rows.length)} محل مسجل${pending ? ` — ${num(pending)} بانتظار الموافقة` : ''}`}
      active="/admin/merchants"
      actions={<a className="chip" href="/merchant/signup">➕ تسجيل محل جديد</a>}
    >
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}
      <div className="card">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#6b7a76', textAlign: 'right', fontSize: 12 }}>
              <th style={{ padding: '6px 8px' }}>المحل</th>
              <th style={{ padding: '6px 8px' }}>التصنيف</th>
              <th style={{ padding: '6px 8px' }}>المنطقة</th>
              <th style={{ padding: '6px 8px' }}>التليفون</th>
              <th style={{ padding: '6px 8px' }}>منتجات</th>
              <th style={{ padding: '6px 8px' }}>طلبات</th>
              <th style={{ padding: '6px 8px' }}>العمولة</th>
              <th style={{ padding: '6px 8px' }}>الحالة</th>
              <th style={{ padding: '6px 8px' }}>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} style={{ borderTop: '1px solid #eef2f0' }}>
                <td style={{ padding: '8px' }}>
                  <div style={{ fontWeight: 700 }}>{m.nameAr}</div>
                  <div style={{ fontSize: 11, color: '#6b7a76' }}>{m.slug} · {when(m.createdAt)}</div>
                </td>
                <td style={{ padding: '8px' }}>{m.categoryName ?? '—'}</td>
                <td style={{ padding: '8px' }}>{m.area ?? m.zoneCode ?? '—'}</td>
                <td style={{ padding: '8px', direction: 'ltr', textAlign: 'right' }} className="num">{m.phone ?? '—'}</td>
                <td style={{ padding: '8px' }} className="num">{num(m.productsCount)}</td>
                <td style={{ padding: '8px' }} className="num">{num(m.ordersCount)}</td>
                <td style={{ padding: '8px' }} className="num">{m.commissionPct}%</td>
                <td style={{ padding: '8px' }}>
                  <span className={`badge ${STATUS[m.status]?.cls ?? 'off'}`}>
                    {STATUS[m.status]?.label ?? m.status}
                  </span>
                  {m.isOpen && <span className="badge ok" style={{ marginInlineStart: 4 }}>مفتوح</span>}
                </td>
                <td style={{ padding: '8px' }}>
                  <ActionButtons
                    url={`/api/v1/admin/merchants/${m.id}`}
                    options={[
                      ...(m.status !== 'active' ? [{ label: 'تفعيل', body: { status: 'active' }, tone: 'primary' as const }] : []),
                      ...(m.status === 'active' ? [{ label: 'إيقاف', body: { status: 'suspended' }, tone: 'danger' as const }] : []),
                      { label: m.isOpen ? 'قفل' : 'فتح', body: { isOpen: !m.isOpen } },
                      { label: 'البوابة', body: {} },
                    ].filter((o) => o.label !== 'البوابة')}
                  />
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr><td colSpan={9} style={{ padding: 16, color: '#6b7a76' }}>مفيش محلات مسجلة لسه.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
