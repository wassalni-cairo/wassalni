# وصلني — دليل البناء والتشغيل

المستودع فيه حاجتين:

| المجلد | إيه ده |
|---|---|
| `app/`, `lib/`, `middleware.ts` | تطبيق Next.js (لوحة الإدارة + بوابة المحلات + الـ API) |
| `apps/customer_app` | تطبيق العميل (Flutter) |
| `apps/courier_app` | تطبيق المندوب (Flutter) |

---

## 1) تشغيل السيرفر محليًا

```bash
npm ci
# محتاج DATABASE_URL (Postgres + PostGIS) و ADMIN_PASSWORD
DATABASE_URL='postgresql://user:pass@host/db?sslmode=require' \
ADMIN_PASSWORD='كلمة-سر-قوية' \
npx next dev
```

- الصفحات: `/login` → `/` (النظرة العامة)، `/admin/*`، `/merchant`.
- الـ API العام: `/api/v1/*` (مفتوح للتطبيقات، مش محتاج جلسة).
- السكيما والبيانات التجريبية: `db/schema.sql` ثم `db/migrations/002_order_flow.sql` ثم `db/seed.sql`.

### متغيرات البيئة على السيرفر

| المتغير | الغرض |
|---|---|
| `DATABASE_URL` | اتصال Postgres (Neon أو غيره) — لازم `sslmode=require` |
| `ADMIN_PASSWORD` | كلمة سر المالك + مفتاح توقيع الجلسة (HMAC) |
| `ADMIN_EMAIL` | إيميل المالك (اختياري، افتراضي `owner@wassalni.local`) |
| `ADMIN_EMAIL_2` / `ADMIN_PASSWORD_2` / `ADMIN_NAME_2` / `ADMIN_ROLE_2` | حساب إضافي بصلاحيات كاملة (مثال: مصطفي) |
| `PORT` | بورت التشغيل (Render بيحدده لوحده) |

### النشر على Render

- الخدمة: Web Service، خطة Free، Node.
- Build Command: `npm ci --omit=dev` (مش بنعمل `next build` على Render — الذاكرة 512 ميجا مش كفاية).
- Start Command: `npx next start -p $PORT`.
- مجلد `.next` مبني وجاهز جوه المستودع، فأي تعديل في كود Next لازم يتعمله `next build` محليًا قبل الـpush.
- Render مش بيعمل deploy تلقائي على الـpush حاليًا: من الداشبورد **Manual Deploy → Deploy latest commit**، أو نضيف Deploy Hook من Settings.

---

## 2) بناء تطبيقات الأندرويد

### الإصدارات المطلوبة

| الأداة | الإصدار اللي اتبنى عليه |
|---|---|
| Flutter | **3.50.4** (stable) |
| Dart SDK | `>=3.5.0 <4.0.0` |
| JDK | **17** (Temurin) |
| Android SDK | platform **35** + build-tools **35.0.0** + platform-tools |

### الأوامر

```bash
export ANDROID_SDK_ROOT=$HOME/Android/sdk
export ANDROID_HOME=$ANDROID_SDK_ROOT
export JAVA_HOME=/path/to/jdk-17

# تطبيق العميل
cd apps/customer_app
flutter pub get
flutter build apk --release --target-platform android-arm64 --split-per-abi
# الناتج: build/app/outputs/flutter-apk/app-arm64-v8a-release.apk

# تطبيق المندوب
cd ../courier_app
flutter pub get
flutter build apk --release --target-platform android-arm64 --split-per-abi
```

على جهاز ذاكرته 2 جيجا: `android/gradle.properties` مضبوط على `-Xmx1024m` و`org.gradle.workers.max=1` و`org.gradle.daemon=false` — سيبها كده، ولو البناء وقع بذاكرة نزّل `-Xmx` لـ`768m`.

### أسماء الحزم

| التطبيق | applicationId |
|---|---|
| العميل | `com.wassalni.wassalni_customer` |
| المندوب | `com.wassalni.wassalni_courier` |

### عنوان السيرفر جوه التطبيقات

- المكان الوحيد: `lib/config.dart` → `AppConfig.defaultBaseUrl`.
- القيمة الحالية: `https://wassalni-g5zu.onrender.com/api/v1`
- يتغيّر وقت البناء من غير تعديل كود:
  ```bash
  flutter build apk --release --dart-define=API=https://your-host.example/api/v1
  ```
- المستخدم يقدر يغيّر العنوان من شاشة الإعدادات جوه التطبيق (بيتخزن في ملف JSON محلي)، والملف بيكسب على القيمة المبنية.

### إذن الإنترنت

`android/app/src/main/AndroidManifest.xml` فيه:
```xml
<uses-permission android:name="android.permission.INTERNET"/>
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
```
من غير السطرين دول نسخة الـrelease بتفشل بـ`Failed host lookup` (المتصفح بيشتغل والتطبيق لأ). متشيلهومش.

### التوقيع (مهم)

- الـrelease الحالي بيتوقّع بـ**debug keystore** الافتراضي بتاع Flutter (`android/app/build.gradle.kts` → `signingConfig = signingConfigs.getByName("debug")`).
- ده كافي للتجربة، **مش** كافي للنشر على Google Play. قبل النشر لازم:
  ```bash
  keytool -genkeypair -v -keystore wassalni-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias wassalni
  ```
  وبعدها تضيف `signingConfigs.release` في `android/app/build.gradle.kts` وتقرأ كلمة السر من `key.properties` (الملف ده والمفتاح **مش** بيتحطوا في المستودع).

---

## 3) الـ API — أهم المسارات

| المسار | الوظيفة |
|---|---|
| `GET /api/v1/health` | فحص الخدمة + مصدر البيانات |
| `GET /api/v1/zones` | المناطق والأسعار |
| `POST /api/v1/pricing/quote` | حساب سعر التوصيل |
| `GET /api/v1/merchants` | المحلات المتاحة |
| `POST /api/v1/orders` | إنشاء طلب |
| `GET /api/v1/orders` | قائمة الطلبات |
| `GET /api/v1/orders/{no}` | تفاصيل طلب + تتبّع |
| `POST /api/v1/orders/{no}/accept` | المندوب يقبل الطلب |
| `POST /api/v1/orders/{no}/status` | تغيير الحالة |
| `POST /api/v1/orders/{no}/verify` | تأكيد التسليم بكود OTP |

