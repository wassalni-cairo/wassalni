import './globals.css';

export const metadata = {
  title: 'وصلني — لوحة التحكم',
  description: 'لوحة إدارة منصة التوصيل: مناطق، محلات، مندوبين، طلبات، أسعار',
};

export const viewport = {
  themeColor: '#0E6B57',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
