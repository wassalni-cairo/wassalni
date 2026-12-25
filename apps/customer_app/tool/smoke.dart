// اختبار دخان حقيقي للتطبيقات على السيرفر المنشور — من غير أي جهاز Android.
// بيستخدم نفس طبقة الاتصال (package:http) ونفس المسارات اللي التطبيقين بيستخدموها.
// التشغيل: dart run tool/smoke.dart
import 'dart:convert';
import 'package:http/http.dart' as http;

const base = String.fromEnvironment(
  'API',
  defaultValue: 'https://wassalni.mohamed1994lawyer.workers.dev/api/v1',
);

int passed = 0;
int failed = 0;

void check(String name, bool ok, [String extra = '']) {
  if (ok) {
    passed++;
    print('  ✅ $name ${extra.isEmpty ? '' : '— $extra'}');
  } else {
    failed++;
    print('  ❌ $name ${extra.isEmpty ? '' : '— $extra'}');
  }
}

Future<dynamic> get(String path) async {
  final res = await http.get(Uri.parse('$base$path')).timeout(const Duration(seconds: 20));
  return jsonDecode(utf8.decode(res.bodyBytes));
}

Future<dynamic> post(String path, Map<String, dynamic> body) async {
  final res = await http
      .post(Uri.parse('$base$path'), headers: {'Content-Type': 'application/json'}, body: jsonEncode(body))
      .timeout(const Duration(seconds: 25));
  return {'status': res.statusCode, 'body': jsonDecode(utf8.decode(res.bodyBytes))};
}

Future<void> main() async {
  print('التست بيشتغل على: $base');

  final health = await get('/health');
  check('health', health['status'] == 'ok', 'dataSource=${health['dataSource']}');

  final merchants = await get('/merchants');
  check('قائمة المحلات', (merchants['count'] as int) > 0, '${merchants['count']} محل');
  final merchant = merchants['merchants'][0];
  final slug = merchant['slug'] as String;

  final products = await get('/products/$slug');
  check('منتجات المحل', (products['count'] as int) > 0, '$slug: ${products['count']} منتج');
  final product = products['products'][0];

  final quote = await post('/pricing/quote', {
    'zoneCode': merchant['zoneCode'],
    'distanceKm': 4.2,
  });
  check('حساب السعر', quote['status'] == 200, 'التوصيل ${quote['body']['deliveryFee']} ج.م');

  final created = await post('/orders', {
    'merchantSlug': slug,
    'customerPhone': '+201000000001',
    'customerName': 'عميل اختبار آلي',
    'zoneCode': merchant['zoneCode'],
    'addressLine': 'شارع ٩، المعادي',
    'lat': 29.96,
    'lng': 31.25,
    'items': [
      {'productId': product['id'], 'quantity': 1}
    ],
    'paymentMethod': 'cash_on_delivery',
  });
  check('إنشاء طلب', created['status'] == 201, 'رقم ${created['body']['orderNumber']}');
  final orderNumber = created['body']['orderNumber'] as String;

  final track1 = await get('/orders/$orderNumber/track');
  check('تتبع الطلب (قبل القبول)', track1['status'] == 'placed',
      'المحل: ${track1['merchant']['name']}، خط الطول ${track1['merchant']['lng']}');

  final accepted = await post('/orders/$orderNumber/accept', {'courierPhone': '+201000000002'});
  check('المندوب قبل الطلب', accepted['status'] == 200 && accepted['body']['status'] == 'courier_assigned',
      'الحالة ${accepted['body']['status']}');

  final track2 = await get('/orders/$orderNumber/track');
  check('تتبع بعد تعيين المندوب', track2['courier'] != null,
      'المندوب: ${track2['courier']?['name']}، سجل الحالات ${track2['history'].length}');

  final wrong = await post('/orders/$orderNumber/verify', {'otp': '000000'});
  check('رفض كود غلط', wrong['status'] == 400, '${wrong['body']['message']}');

  final otp = (await get('/orders/$orderNumber'))['deliveryOtp'];
  final ok = await post('/orders/$orderNumber/verify', {'otp': otp});
  check('تأكيد التسليم بالكود الصح', ok['status'] == 200 && ok['body']['status'] == 'delivered');

  final track3 = await get('/orders/$orderNumber/track');
  check('التتبع بعد التسليم', track3['status'] == 'delivered', '${track3['history'].length} حالة في السجل');

  print('\nالنتيجة: $passed نجح، $failed فشل');
  if (failed > 0) throw StateError('فيه اختبارات فشلت');
}
