'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Opt = { label: string; body?: Record<string, unknown>; tone?: 'primary' | 'danger' | 'plain' };

/** أزرار تغيير حالة: بتنادي الـ API ثم تحدّث بيانات الصفحة. */
export function ActionButtons({
  url,
  method = 'PATCH',
  options,
}: {
  url: string;
  method?: 'PATCH' | 'POST';
  options: Opt[];
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function run(o: Opt) {
    setBusy(o.label);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(o.body ?? {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? 'فشل الإجراء');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {options.map((o) => (
        <button
          key={o.label}
          disabled={busy !== null}
          onClick={() => run(o)}
          style={{
            padding: '5px 10px',
            borderRadius: 8,
            border: '1px solid ' + (o.tone === 'danger' ? '#e6b8b2' : '#d7e3df'),
            background: o.tone === 'primary' ? '#0E6B57' : o.tone === 'danger' ? '#fdf0ee' : '#fff',
            color: o.tone === 'primary' ? '#fff' : o.tone === 'danger' ? '#b23a2b' : '#20312c',
            font: 'inherit',
            fontSize: 12,
            cursor: busy ? 'progress' : 'pointer',
            opacity: busy && busy !== o.label ? 0.6 : 1,
          }}
        >
          {busy === o.label ? '…' : o.label}
        </button>
      ))}
      {error && <span style={{ color: '#c0392b', fontSize: 11.5 }}>{error}</span>}
    </div>
  );
}
