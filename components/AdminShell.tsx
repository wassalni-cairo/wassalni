import Link from 'next/link';
import { LogoutButton } from './LogoutButton';

const LINKS = [
  { href: '/', label: 'الرئيسية', icon: '▦' },
  { href: '/admin/merchants', label: 'المحلات', icon: '🏪' },
  { href: '/admin/couriers', label: 'المناديب', icon: '🛵' },
  { href: '/admin/shipments', label: 'الشحنات', icon: '📦' },
  { href: '/admin/complaints', label: 'الشكاوى', icon: '💬' },
  { href: '/admin/reports', label: 'التقارير', icon: '📈' },
  { href: '/admin/roles', label: 'الصلاحيات', icon: '🔐' },
  { href: '/merchant', label: 'بوابة المحلات', icon: '🧾' },
  { href: '/merchant/signup', label: 'تسجيل محل', icon: '➕' },
];

/** الهيكل المشترك لصفحات الإدارة: سايدبار + ترويسة. */
export function AdminShell({
  title,
  subtitle,
  active,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  active: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">و</div>
          <div>
            <div className="brand-name">وصلني</div>
            <div className="brand-tag">لوحة الإدارة</div>
          </div>
        </div>
        <nav className="nav">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={l.href === active ? 'active' : ''}>
              <span style={{ width: 18, display: 'inline-block' }}>{l.icon}</span> {l.label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: 18 }}>
          <LogoutButton />
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <div>
            <h1 className="page-title">{title}</h1>
            {subtitle && <p className="page-sub">{subtitle}</p>}
          </div>
          {actions}
        </div>
        {children}
        <p className="footer">وصلني — القاهرة والجيزة · الأسعار بالجنيه المصري</p>
      </main>
    </div>
  );
}
