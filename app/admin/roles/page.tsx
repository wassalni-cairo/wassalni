import { listUsers } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { ActionButtons } from '@/components/ActionButtons';
import { num, when } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const ROLE_AR: Record<string, string> = {
  customer: 'عميل', courier: 'مندوب', merchant: 'صاحب محل', admin: 'إدارة', support: 'دعم',
};

/** مصفوفة الصلاحيات المعتمدة في المنصة (مرجع للفريق). */
const MATRIX: { ability: string; customer: boolean; merchant: boolean; courier: boolean; support: boolean; admin: boolean }[] = [
  { ability: 'تصفح المحلات والمنتجات', customer: true, merchant: false, courier: false, support: true, admin: true },
  { ability: 'إنشاء طلب', customer: true, merchant: false, courier: false, support: false, admin: false },
  { ability: 'قبول/رفض طلبات المحل', customer: false, merchant: true, courier: false, support: false, admin: true },
  { ability: 'إضافة وتعديل منتجات المحل', customer: false, merchant: true, courier: false, support: false, admin: true },
  { ability: 'قبول الطلبات والتوصيل', customer: false, merchant: false, courier: true, support: false, admin: false },
  { ability: 'تأكيد التسليم بكود العميل', customer: false, merchant: false, courier: true, support: false, admin: false },
  { ability: 'الرد على الشكاوى', customer: false, merchant: false, courier: false, support: true, admin: true },
  { ability: 'تعديل المناطق والأسعار', customer: false, merchant: false, courier: false, support: false, admin: true },
  { ability: 'اعتماد المحلات والمناديب', customer: false, merchant: false, courier: false, support: false, admin: true },
  { ability: 'تغيير أدوار المستخدمين', customer: false, merchant: false, courier: false, support: false, admin: true },
];

const mark = (v: boolean) => (v ? '✓' : '—');

export default async function RolesPage() {
  let users: Awaited<ReturnType<typeof listUsers>> = [];
  let error: string | null = null;
  try {
    users = await listUsers();
  } catch (e) {
    error = (e as Error).message;
  }
  const staff = users.filter((u) => u.role !== 'customer');

  return (
    <AdminShell
      title="الصلاحيات"
      subtitle="أدوار المستخدمين ومصفوفة الصلاحيات — كل تغيير بيتحفظ في قاعدة البيانات فورًا"
      active="/admin/roles"
    >
      {error && <div className="card" style={{ color: '#b23a2b' }}>تعذر تحميل البيانات: {error}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>مصفوفة الصلاحيات</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead>
            <tr style={{ color: '#6b7a76', fontSize: 12 }}>
              <th style={{ textAlign: 'right', padding: '6px 4px' }}>الصلاحية</th>
              <th>عميل</th><th>محل</th><th>مندوب</th><th>دعم</th><th>إدارة</th>
            </tr>
          </thead>
          <tbody>
            {MATRIX.map((row) => (
              <tr key={row.ability} style={{ borderTop: '1px solid #eef2f0', textAlign: 'center' }}>
                <td style={{ textAlign: 'right', padding: '6px 4px' }}>{row.ability}</td>
                <td>{mark(row.customer)}</td><td>{mark(row.merchant)}</td><td>{mark(row.courier)}</td>
                <td>{mark(row.support)}</td><td>{mark(row.admin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>المستخدمون ({num(users.length)} — فريق {num(staff.length)})</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#6b7a76', textAlign: 'right', fontSize: 12 }}>
              <th style={{ padding: '6px 8px' }}>الاسم</th>
              <th style={{ padding: '6px 8px' }}>التليفون</th>
              <th style={{ padding: '6px 8px' }}>الدور</th>
              <th style={{ padding: '6px 8px' }}>الحساب</th>
              <th style={{ padding: '6px 8px' }}>طلبات</th>
              <th style={{ padding: '6px 8px' }}>مسجل</th>
              <th style={{ padding: '6px 8px' }}>تغيير الدور</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ borderTop: '1px solid #eef2f0' }}>
                <td style={{ padding: '8px' }}>{u.fullName ?? '—'}</td>
                <td style={{ padding: '8px', direction: 'ltr', textAlign: 'right' }} className="num">{u.phone}</td>
                <td style={{ padding: '8px' }}>
                  <span className={`badge ${u.role === 'admin' ? 'done' : u.role === 'customer' ? 'off' : 'run'}`}>
                    {ROLE_AR[u.role] ?? u.role}
                  </span>
                </td>
                <td style={{ padding: '8px' }}>
                  <span className={`badge ${u.status === 'active' ? 'ok' : u.status === 'pending' ? 'wait' : 'off'}`}>
                    {u.status === 'active' ? 'نشط' : u.status === 'pending' ? 'معلّق' : 'موقوف'}
                  </span>
                </td>
                <td style={{ padding: '8px' }} className="num">{num(u.ordersCount)}</td>
                <td style={{ padding: '8px' }} className="num">{when(u.createdAt)}</td>
                <td style={{ padding: '8px' }}>
                  <ActionButtons
                    url={`/api/v1/admin/users/${u.id}`}
                    options={[
                      ...(u.role !== 'support' ? [{ label: 'دعم', body: { role: 'support' } }] : []),
                      ...(u.role !== 'admin' ? [{ label: 'إدارة', body: { role: 'admin' }, tone: 'primary' as const }] : []),
                      ...(u.role !== 'customer' ? [{ label: 'رجوع لعميل', body: { role: 'customer' } }] : []),
                      ...(u.status === 'active' ? [{ label: 'إيقاف', body: { status: 'suspended' }, tone: 'danger' as const }] : [{ label: 'تنشيط', body: { status: 'active' } }]),
                    ]}
                  />
                </td>
              </tr>
            ))}
            {users.length === 0 && !error && (
              <tr><td colSpan={7} style={{ padding: 16, color: '#6b7a76' }}>مفيش مستخدمين.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
