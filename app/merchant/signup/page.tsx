import { listCategories } from '@/lib/db';
import { AdminShell } from '@/components/AdminShell';
import { SignupForm } from './SignupForm';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  let categories: { slug: string; nameAr: string }[] = [];
  try {
    categories = (await listCategories()).map((c) => ({ slug: c.slug, nameAr: c.nameAr }));
  } catch {
    categories = [];
  }

  return (
    <AdminShell
      title="تسجيل محل جديد"
      subtitle="المحل بيتسجل بحالة (بانتظار الموافقة) لحد ما الإدارة تفعّله من صفحة المحلات"
      active="/merchant/signup"
    >
      <SignupForm categories={categories} />
    </AdminShell>
  );
}
