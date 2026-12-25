import { listComplaints } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { ActionButtons } from '@/components/ActionButtons';
import { when, num } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: 'مفتوحة', cls: 'wait' },
  in_progress: { label: 'جاري المعالجة', cls: 'run' },
  resolved: { label: 'اتحلت', cls: 'done' },
  rejected: { label: 'مرفوضة', cls: 'off' },
};

export default async function ComplaintsPage() {
  let rows: Awaited<ReturnType<typeof listComplaints>> = [];
  let error: string | null = null;
  try {
    rows = await listComplaints();
  } catch (e) {
    error = (e as Error).message;
  }
  const open = rows.filter((r) => r.status === 'open').length;

  return (
    <AdminShell
      title="الشكاوى"
      subtitle={`${num(rows.length)} شكوى — ${num(open)} مفتوحة`}
      active="/admin/complaints"
    >
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}
      <div style={{ display: 'grid', gap: 10 }}>
        {rows.map((c) => (
          <div key={c.id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{c.subject}</div>
                <div style={{ fontSize: 11.5, color: '#6b7a76', marginTop: 2 }}>
                  {c.byName ?? 'عميل'} · <span className="num" style={{ direction: 'ltr', display: 'inline-block' }}>{c.byPhone}</span>
                  {c.orderNumber ? ` · طلب ${c.orderNumber}` : ''} · {when(c.createdAt)} · أولوية {c.priority}
                </div>
                <p style={{ fontSize: 13, margin: '8px 0 0', lineHeight: 1.7 }}>{c.body}</p>
                {c.resolutionNote && (
                  <p style={{ fontSize: 12, color: '#0E6B57', margin: '6px 0 0' }}>الحل: {c.resolutionNote}</p>
                )}
              </div>
              <span className={`badge ${STATUS[c.status]?.cls ?? 'off'}`}>{STATUS[c.status]?.label ?? c.status}</span>
            </div>
            <div style={{ marginTop: 10 }}>
              <ActionButtons
                url={`/api/v1/admin/complaints/${c.id}`}
                options={[
                  { label: 'ابدأ المعالجة', body: { status: 'in_progress' } },
                  { label: 'تم الحل', body: { status: 'resolved', note: 'تم الحل من الإدارة' }, tone: 'primary' },
                  { label: 'رفض', body: { status: 'rejected', note: 'مرفوضة بعد المراجعة' }, tone: 'danger' },
                ]}
              />
            </div>
          </div>
        ))}
        {rows.length === 0 && !error && <div className="card" style={{ color: '#6b7a76' }}>مفيش شكاوى.</div>}
      </div>
    </AdminShell>
  );
}
