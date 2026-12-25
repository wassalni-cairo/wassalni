// هارنس معاينة: بيفتح شاشة التتبع الحقيقية على طلب حقيقي من الـ API المنشور.
// الاستخدام: /?order=ORD-2007  (ده مش جزء من التطبيق، أداة اختبار/تصوير بس)
import 'package:flutter/material.dart';

import 'config.dart';
import 'main.dart' show Api;
import 'tracking.dart';

void main() {
  final order = Uri.base.queryParameters['order'] ?? 'ORD-2007';
  runApp(
    MaterialApp(
      debugShowCheckedModeBanner: false,
      locale: const Locale('ar', 'EG'),
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0E6B57)),
        useMaterial3: true,
      ),
      builder: (context, child) => Directionality(textDirection: TextDirection.rtl, child: child!),
      home: FutureBuilder<String>(
        future: AppConfig.baseUrl(),
        builder: (context, snap) {
          if (!snap.hasData) return const Scaffold(body: Center(child: CircularProgressIndicator()));
          return TrackingPage(api: Api(snap.data!), orderNumber: order);
        },
      ),
    ),
  );
}
