'use client';

import { useState } from 'react';
import Link from 'next/link';

type Cat = { slug: string; nameAr: string };

const F = {
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid #dbe5e1',
  font: 'inherit',
  width: '100%',
  background: '#fff',
} as const;

/** فورم تسجيل محل جديد — بيبعت لـ /api/v1/merchant/signup. */
export function SignupForm({ categories }: { categories: Cat[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ nameAr: string; slug: string; status: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = {
      nameAr: String(fd.get('nameAr') ?? ''),
      ownerName: String(fd.get('ownerName') ?? ''),
      phone: String(fd.get('phone') ?? '').trim(),
      categorySlug: String(fd.get('categorySlug') ?? '') || undefined,
      area: String(fd.get('area') ?? '') || undefined,
      governorate: String(fd.get('governorate') ?? '') || undefined,
      addressLine: String(fd.get('addressLine') ?? '') || undefined,
      description: String(fd.get('description') ?? '') || undefined,
    };
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/merchant/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? 'تعذر التسجيل');
      setDone(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <h2 style={{ color: '#0E6B57' }}>تم تسجيل المحل ✓</h2>
        <p style={{ fontSize: 13.5, lineHeight: 1.8 }}>
          <b>{done.nameAr}</b> اتسجل باسم <span className="num" style={{ direction: 'ltr', display: 'inline-block' }}>{done.slug}</span> وحالته
          الآن <b>{done.status === 'pending' ? 'بانتظار موافقة الإدارة' : done.status}</b>.
          <br />
          بعد الموافقة تقدر تضيف منتجات وتستقبل طلبات من بوابة المحلات.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Link className="chip" href={`/merchant/products?merchant=${done.slug}`}>إضافة منتجات</Link>
          <Link className="chip" href="/admin/merchants">قائمة المحلات</Link>
          <button className="chip" onClick={() => setDone(null)}>تسجيل محل تاني</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card" style={{ maxWidth: 720, display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          اسم المحل *
          <input name="nameAr" required minLength={3} style={F} placeholder="مثال: سوبر ماركت النور" />
        </label>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          اسم صاحب المحل
          <input name="ownerName" style={F} placeholder="محمد أحمد" />
        </label>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          تليفون المحل *
          <input name="phone" required style={{ ...F, direction: 'ltr' }} placeholder="+201012345678" inputMode="tel" />
        </label>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          التصنيف
          <select name="categorySlug" style={F} defaultValue="">
            <option value="">— اختياري —</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>{c.nameAr}</option>
            ))}
          </select>
        </label>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          المنطقة / الحي
          <input name="area" style={F} placeholder="المعادي" />
        </label>
        <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
          المحافظة
          <select name="governorate" style={F} defaultValue="القاهرة">
            <option value="القاهرة">القاهرة</option>
            <option value="الجيزة">الجيزة</option>
          </select>
        </label>
      </div>
      <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
        العنوان بالتفصيل
        <input name="addressLine" style={F} placeholder="شارع 9، المعادي" />
      </label>
      <label style={{ fontSize: 12.5, color: '#6b7a76' }}>
        وصف قصير
        <textarea name="description" rows={3} style={F} placeholder="بقالة ومنتجات منزلية، توصيل خلال ٣٠ دقيقة" />
      </label>
      {error && <div style={{ color: '#c0392b', fontSize: 13 }}>{error}</div>}
      <button
        type="submit"
        disabled={busy}
        style={{
          justifySelf: 'start',
          padding: '11px 22px',
          borderRadius: 10,
          border: 'none',
          background: '#0E6B57',
          color: '#fff',
          font: 'inherit',
          fontWeight: 700,
          cursor: busy ? 'progress' : 'pointer',
        }}
      >
        {busy ? '…' : 'تسجيل المحل'}
      </button>
    </form>
  );
}
