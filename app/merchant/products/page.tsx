import { listMerchants, merchantProductsFor } from '@/lib/db';
import { NewProductForm, ToggleProduct } from './ProductForms';

export const dynamic = 'force-dynamic';

const egp = (n: number) =>
  new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export default async function MerchantProductsPage({
  searchParams,
}: {
  searchParams?: Promise<{ merchant?: string }>;
}) {
  const slug = (await searchParams)?.merchant ?? 'nour-market';

  let merchants: Awaited<ReturnType<typeof listMerchants>> = [];
  let products: Awaited<ReturnType<typeof merchantProductsFor>> = [];
  let live = false;
  try {
    [merchants, products] = await Promise.all([listMerchants(), merchantProductsFor(slug)]);
    live = true;
  } catch {
    live = false;
  }
  const merchant = merchants.find((m) => m.slug === slug);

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
          <a href="/merchant">الطلبات</a>
          <a className="active" href="/merchant/products">المنتجات</a>
          <a className="soon" href="#">المستحقات</a>
          <a href="/">لوحة الإدارة</a>
        </nav>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h1 className="page-title">منتجات {merchant?.nameAr ?? slug}</h1>
            <p className="page-sub">إضافة منتجات، تعديل السعر والصورة، وإيقاف منتج</p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {merchants.map((m) => (
              <a key={m.slug} href={`/merchant/products?merchant=${m.slug}`} className={`chip ${m.slug === slug ? '' : 'warn'}`}>
                {m.nameAr}
              </a>
            ))}
            <div className={`chip ${live ? '' : 'warn'}`}>{live ? 'متصل بالخادم' : 'تعذر الاتصال'}</div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>إضافة منتج</h2>
            <span>الصورة برابط (URL)</span>
          </div>
          <NewProductForm merchantSlug={slug} />
        </div>

        <div className="card">
          <div className="card-head">
            <h2>المنتجات</h2>
            <span>{products.length} منتج</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>المنتج</th>
                <th>السعر</th>
                <th>المخزون</th>
                <th>الحالة</th>
                <th>إجراء</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt={p.nameAr} width={34} height={34} style={{ borderRadius: 8, objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: 34, height: 34, borderRadius: 8, background: '#e6f2ee' }} />
                      )}
                      <span>{p.nameAr}</span>
                    </div>
                  </td>
                  <td className="num">{egp(p.price)} ج.م</td>
                  <td className="num">{p.stock}</td>
                  <td>
                    <span className={`badge ${p.isActive ? 'ok' : 'off'}`}>{p.isActive ? 'معروض' : 'موقوف'}</span>
                  </td>
                  <td><ToggleProduct id={p.id} isActive={p.isActive} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {products.length === 0 && <p className="note">مفيش منتجات للمحل ده لحد الآن.</p>}
        </div>

        <p className="footer">بوابة المحلات — نسخة تجريبية.</p>
      </main>
    </div>
  );
}
