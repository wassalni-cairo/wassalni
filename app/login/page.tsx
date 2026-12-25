'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** شاشة دخول عربية بسيطة للوحة الإدارة وبوابة المحلات. */
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() || undefined, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? 'تعذر الدخول');
      const next = new URLSearchParams(window.location.search).get('next') || '/';
      router.replace(next.startsWith('/') ? next : '/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(180deg,#f6f8f7,#eaf2ef)',
        padding: 20,
      }}
    >
      <form
        onSubmit={submit}
        style={{
          background: '#fff',
          border: '1px solid #e3e9e7',
          borderRadius: 18,
          padding: '28px 26px',
          width: '100%',
          maxWidth: 380,
          boxShadow: '0 10px 30px rgba(14,107,87,.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: '#F5A524',
              color: '#3a2400',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              fontSize: 18,
            }}
          >
            و
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 19 }}>وصلني</div>
            <div style={{ fontSize: 11, color: '#6b7a76' }}>لوحة الإدارة وبوابة المحلات</div>
          </div>
        </div>

        <label style={{ fontSize: 13, color: '#6b7a76' }}>البريد الإلكتروني (لو عندك حساب بإيميل)</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          dir="ltr"
          autoComplete="username"
          placeholder="name@example.com"
          style={{
            width: '100%',
            marginTop: 6,
            marginBottom: 12,
            padding: '10px 12px',
            borderRadius: 10,
            border: '1px solid #e3e9e7',
            font: 'inherit',
          }}
        />

        <label style={{ fontSize: 13, color: '#6b7a76' }}>كلمة السر</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          dir="ltr"
          style={{
            width: '100%',
            marginTop: 6,
            marginBottom: 14,
            padding: '10px 12px',
            borderRadius: 10,
            border: '1px solid #e3e9e7',
            font: 'inherit',
          }}
        />
        {error && <div style={{ color: '#c0392b', fontSize: 12.5, marginBottom: 10 }}>{error}</div>}
        <button
          type="submit"
          disabled={busy || password.length === 0}
          style={{
            width: '100%',
            padding: '11px 14px',
            borderRadius: 10,
            border: 'none',
            background: '#0E6B57',
            color: '#fff',
            font: 'inherit',
            fontWeight: 700,
            cursor: busy ? 'progress' : 'pointer',
            opacity: password.length === 0 ? 0.6 : 1,
          }}
        >
          {busy ? '…' : 'دخول'}
        </button>
        <p style={{ fontSize: 11, color: '#6b7a76', marginTop: 14, marginBottom: 0 }}>
          الصفحة دي للفريق وأصحاب المحلات. تطبيقات العميل والمندوب مش بتستخدمها.
        </p>
      </form>
    </div>
  );
}
