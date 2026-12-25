# وصلني — لوحة الإدارة و API

Next.js 15 (App Router) + Neon Postgres. نفس الكود بيشتغل على Node عادي (Render/Koyeb/Fly) أو على Cloudflare Workers.

## متغيرات البيئة المطلوبة
- `DATABASE_URL` — رابط Neon (postgres://...)
- `ADMIN_PASSWORD` — كلمة سر لوحة الإدارة وبوابة المحلات (موجودة في الـVault)

## تشغيل محلي
```
npm ci && npm run build && npm start
```

## نشر على Render (free web service)
- Build: `npm ci && npm run build`
- Start: `npx next start -p $PORT`
