import 'dart:convert';
import 'dart:io';
import 'package:path_provider/path_provider.dart';

/// إعدادات التطبيق — عنوان السيرفر قابل للتغيير من غير إعادة بناء.
///
/// التخزين في ملف JSON داخل مجلد التطبيق (مفيش أي حزمة native معقدة).
/// الافتراضي بيتبني وقت الترجمة من `--dart-define=API=...`، ولو المستخدم
/// غيّر العنوان من شاشة الإعدادات، الملف هو اللي بيكسب.
class AppConfig {
  static const String defaultBaseUrl = String.fromEnvironment(
    'API',
    defaultValue: 'https://wassalni-g5zu.onrender.com/api/v1',
  );

  /// رقم المندوب اللي التطبيق بيسجل باسمه (بيتبني بـ --dart-define=COURIER_PHONE=...).
  static const String courierPhone = String.fromEnvironment(
    'COURIER_PHONE',
    defaultValue: '+201000000002',
  );

  static const String brandName = 'وصلني';
  static const String brandTagline = 'من باب المحل لبابك';

  static File? _file;

  static Future<File> _configFile() async {
    if (_file != null) return _file!;
    final dir = await getApplicationSupportDirectory();
    _file = File('${dir.path}/wassalni_config.json');
    return _file!;
  }

  /// العنوان المحفوظ، أو الافتراضي لو مفيش.
  static Future<String> baseUrl() async {
    try {
      final f = await _configFile();
      if (!await f.exists()) return defaultBaseUrl;
      final map = jsonDecode(await f.readAsString()) as Map<String, dynamic>;
      final url = (map['apiBaseUrl'] as String?)?.trim();
      if (url == null || url.isEmpty) return defaultBaseUrl;
      return url;
    } catch (_) {
      return defaultBaseUrl;
    }
  }

  /// حفظ عنوان جديد. بيرجع رسالة خطأ، أو null لو الحفظ نجح.
  static Future<String?> saveBaseUrl(String raw) async {
    final url = normalize(raw);
    if (url == null) {
      return 'العنوان غير صحيح. لازم يبدأ بـ http:// أو https:// وينتهي بـ /api/v1';
    }
    try {
      final f = await _configFile();
      await f.parent.create(recursive: true);
      await f.writeAsString(jsonEncode({'apiBaseUrl': url}));
      return null;
    } catch (e) {
      return 'تعذر الحفظ: $e';
    }
  }

  static Future<void> reset() async {
    try {
      final f = await _configFile();
      if (await f.exists()) await f.delete();
    } catch (_) {}
  }

  /// تنظيف العنوان: شيل المسافات وآخر /، وتأكيد الشكل.
  static String? normalize(String raw) {
    var url = raw.trim();
    if (url.isEmpty) return null;
    if (!url.startsWith('http://') && !url.startsWith('https://')) return null;
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    if (!url.endsWith('/api/v1')) {
      url = '$url/api/v1';
    }
    return url;
  }
}
