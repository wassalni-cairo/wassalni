/** تنسيقات مشتركة للصفحات. */
export const egp = (n: number) =>
  `${new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(n || 0)} ج.م`;

export const when = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
};

export const num = (n: number) => new Intl.NumberFormat('ar-EG').format(n || 0);
