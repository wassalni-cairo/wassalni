'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/**
 * أزرار المحل على الطلب: قبول / بدء التجهيز / جاهز للاستلام.
 * بتنادي الـ API على نفس الأصل ثم تحدّث الصفحة.
 */
const NEXT: Record<string, { label: string; status: string }[]> = {
  placed: [
    { label: 'قبول الطلب', status: 'merchant_accepted' },
    { label: 'رفض', status: 'merchant_rejected' },
  ],
  merchant_accepted: [{ label: 'ابدأ التجهيز', status: 'preparing' }],
  preparing: [{ label: 'جاهز للاستلام', status: 'ready_for_pickup' }],
};

export function OrderActions({ orderNumber, status }: { orderNumber: string; status: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const actions = NEXT[status] ?? [];

  if (actions.length === 0) {
    return <span style={{ color: '#6b7a76', fontSize: 12 }}>—</span>;
  }

  async function act(next: string) {
    setBusy(next);
    setError(null);
    try {
      const res = await fetch(`/api/v1/orders/${orderNumber}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message ?? `خطأ ${res.status}`);
      }
      startTransition(() => router.refresh());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {actions.map((a) => (
        <button
          key={a.status}
          onClick={() => act(a.status)}
          disabled={busy !== null}
          style={{
            font: 'inherit',
            fontSize: 12,
            padding: '5px 10px',
            borderRadius: 8,
            border: '1px solid #0E6B57',
            background: a.status === 'merchant_rejected' ? '#fff' : '#0E6B57',
            color: a.status === 'merchant_rejected' ? '#c0392b' : '#fff',
            cursor: busy ? 'progress' : 'pointer',
            opacity: busy && busy !== a.status ? 0.6 : 1,
          }}
        >
          {busy === a.status ? '…' : a.label}
        </button>
      ))}
      {error && <span style={{ color: '#c0392b', fontSize: 11 }}>{error}</span>}
    </div>
  );
}
