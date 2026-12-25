'use client';
import { useRouter } from 'next/navigation';

/** خروج: يمسح كوكي الجلسة ويرجّع لشاشة الدخول. */
export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch('/api/auth/login', { method: 'DELETE' });
        router.replace('/login');
      }}
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: 10,
        border: '1px solid rgba(255,255,255,.25)',
        background: 'transparent',
        color: '#eaf2ef',
        font: 'inherit',
        fontSize: 13,
        cursor: 'pointer',
      }}
    >
      خروج
    </button>
  );
}
