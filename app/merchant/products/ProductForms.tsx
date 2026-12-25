'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** فورم إضافة منتج للمحل (اسم + سعر + رابط صورة + وصف). */
export function NewProductForm({ merchantSlug }: { merchantSlug: string }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch('/api/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantSlug,
          nameAr: name,
          price: Number(price),
          imageUrl: imageUrl || undefined,
          description: description || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? `خطأ ${res.status}`);
      setMsg(`اتضاف: ${data.nameAr}`);
      setName('');
      setPrice('');
      setImageUrl('');
      setDescription('');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field: React.CSSProperties = {
    font: 'inherit',
    padding: '8px 10px',
    borderRadius: 9,
    border: '1px solid #e3e9e7',
    width: '100%',
  };

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 8, gridTemplateColumns: '2fr 1fr 2fr', alignItems: 'start' }}>
      <input style={field} placeholder="اسم المنتج" value={name} onChange={(e) => setName(e.target.value)} required />
      <input style={field} placeholder="السعر (ج.م)" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" required />
      <input style={field} placeholder="رابط صورة (اختياري)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} dir="ltr" />
      <input style={{ ...field, gridColumn: '1 / span 3' }} placeholder="وصف مختصر (اختياري)" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div style={{ gridColumn: '1 / span 3', display: 'flex', gap: 10, alignItems: 'center' }}>
        <button
          type="submit"
          disabled={busy}
          style={{ font: 'inherit', padding: '8px 16px', borderRadius: 9, border: 'none', background: '#0E6B57', color: '#fff', cursor: busy ? 'progress' : 'pointer' }}
        >
          {busy ? '…' : 'إضافة المنتج'}
        </button>
        {msg && <span style={{ color: '#1e8449', fontSize: 12 }}>{msg}</span>}
        {error && <span style={{ color: '#c0392b', fontSize: 12 }}>{error}</span>}
      </div>
    </form>
  );
}

/** تبديل تفعيل/إيقاف منتج. */
export function ToggleProduct({ id, isActive }: { id: string; isActive: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function toggle() {
    setBusy(true);
    try {
      await fetch(`/api/v1/products/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !isActive }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      style={{
        font: 'inherit',
        fontSize: 12,
        padding: '4px 10px',
        borderRadius: 8,
        border: '1px solid ' + (isActive ? '#c0392b' : '#0E6B57'),
        background: '#fff',
        color: isActive ? '#c0392b' : '#0E6B57',
        cursor: busy ? 'progress' : 'pointer',
      }}
    >
      {busy ? '…' : isActive ? 'إيقاف' : 'تفعيل'}
    </button>
  );
}
