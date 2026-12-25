import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'main.dart' show Api;

/// شاشة تتبع الطلب: خريطة OpenStreetMap (بلاطات مباشرة) + حالة المندوب + إشعارات داخل التطبيق.
/// بتسأل السيرفر كل ٥ ثواني (polling)، وكل تغيّر في الحالة بيتحوّل لإشعار جوه التطبيق.
class TrackingPage extends StatefulWidget {
  const TrackingPage({super.key, required this.api, required this.orderNumber});

  final Api api;
  final String orderNumber;

  @override
  State<TrackingPage> createState() => _TrackingPageState();
}

class _TrackingPageState extends State<TrackingPage> {
  static const _labels = {
    'placed': 'وصل للمحل — مستني القبول',
    'merchant_accepted': 'المحل قبل الطلب',
    'preparing': 'جاري التجهيز',
    'ready_for_pickup': 'جاهز للمندوب',
    'courier_assigned': 'مندوب في الطريق للمحل',
    'picked_up': 'المندوب استلم طلبك',
    'delivered': 'تم التسليم',
    'cancelled_by_customer': 'ملغي',
    'cancelled_by_merchant': 'ملغي من المحل',
    'cancelled_by_admin': 'ملغي من الإدارة',
  };

  Map<String, dynamic>? _track;
  String? _error;
  Timer? _timer;
  String? _lastStatus;
  final List<Map<String, String>> _notifications = [];

  @override
  void initState() {
    super.initState();
    _refresh();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => _refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final data = await widget.api.get('/orders/${widget.orderNumber}/track');
      final map = Map<String, dynamic>.from(data as Map);
      final status = map['status'] as String?;
      if (status != null && status != _lastStatus) {
        if (_lastStatus != null) {
          final now = TimeOfDay.now();
          _notifications.insert(0, {
            'title': _labels[status] ?? status,
            'time': '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}',
          });
        }
        _lastStatus = status;
      }
      if (!mounted) return;
      setState(() {
        _track = map;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = _track;
    final merchant = t?['merchant'] as Map?;
    final courier = t?['courier'] as Map?;
    final status = t?['status'] as String?;

    return Scaffold(
      appBar: AppBar(
        title: Text('تتبع الطلب ${widget.orderNumber}'),
        actions: [
          IconButton(
            tooltip: 'الإشعارات',
            onPressed: _showNotifications,
            icon: Badge(
              isLabelVisible: _notifications.isNotEmpty,
              label: Text('${_notifications.length}'),
              child: const Icon(Icons.notifications_outlined),
            ),
          ),
          IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null)
              Card(
                color: const Color(0xFFFDECEA),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text(_error!, style: const TextStyle(color: Color(0xFFB23A2B))),
                ),
              ),
            if (t != null) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_labels[status] ?? status ?? '',
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 6),
                    Text('المحل: ${merchant?['name'] ?? '—'}'),
                    Text('الإجمالي: ${t['total']} ج.م (توصيل ${t['deliveryFee']})'),
                    const SizedBox(height: 8),
                    Row(children: [
                      const Icon(Icons.two_wheeler, size: 18),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          courier == null
                              ? 'لسه مفيش مندوب متعيّن على الطلب'
                              : (courier['lat'] == null
                                  ? 'المندوب: ${courier['name']} — لسه مبلّغش عن موقعه'
                                  : 'المندوب: ${courier['name']} — آخر تحديث ${_ago(courier['locatedAt'])}'),
                        ),
                      ),
                    ]),
                  ]),
                ),
              ),
              const SizedBox(height: 12),
              if (merchant != null)
                Builder(builder: (context) {
                  final mLat = _num(merchant['lat']);
                  final mLng = _num(merchant['lng']);
                  final cLat = courier?['lat'] == null ? null : _num(courier!['lat']);
                  final cLng = courier?['lng'] == null ? null : _num(courier!['lng']);
                  // مركز الخريطة في النص بين المحل والمندوب، والزوم بيتوسّع لو المسافة كبيرة،
                  // عشان الاتنين يبانوا دايماً جوه الكادر.
                  final centerLat = cLat == null ? mLat : (mLat + cLat) / 2;
                  final centerLng = cLng == null ? mLng : (mLng + cLng) / 2;
                  final dLatKm = cLat == null ? 0.0 : (mLat - cLat).abs() * 111.0;
                  final dLngKm = cLng == null ? 0.0 : (mLng - cLng).abs() * 111.0 * 0.87;
                  final spread = dLatKm > dLngKm ? dLatKm : dLngKm;
                  final z = spread > 3 ? 12 : (spread > 1.2 ? 13 : 14);
                  return OSMStaticMap(
                    centerLat: centerLat,
                    centerLng: centerLng,
                    courierLat: cLat,
                    courierLng: cLng,
                    zoom: z,
                    merchantName: '${merchant['name']}',
                  );
                }),
              const SizedBox(height: 12),
              Card(
                child: Column(children: [
                  for (final h in (t['history'] as List? ?? const []))
                    ListTile(
                      dense: true,
                      leading: const Icon(Icons.check_circle_outline, size: 18),
                      title: Text(_labels[h['status']] ?? '${h['status']}'),
                      subtitle: Text(_time(h['at'])),
                    ),
                ]),
              ),
            ] else
              const Padding(
                padding: EdgeInsets.all(40),
                child: Center(child: CircularProgressIndicator()),
              ),
          ],
        ),
      ),
    );
  }

  void _showNotifications() {
    showModalBottomSheet<void>(
      context: context,
      builder: (_) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('إشعارات الطلب', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          if (_notifications.isEmpty) const Text('مفيش إشعارات جديدة — الحالة لسه ما اتغيرتش.'),
          for (final n in _notifications)
            ListTile(
              dense: true,
              leading: const Icon(Icons.notifications_active, size: 18),
              title: Text(n['title']!),
              subtitle: Text(n['time']!),
            ),
        ],
      ),
    );
  }

  static double _num(dynamic v) => v is num ? v.toDouble() : double.parse('$v');

  static String _time(dynamic iso) {
    final d = DateTime.tryParse('$iso');
    if (d == null) return '';
    final l = d.toLocal();
    return '${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
  }

  static String _ago(dynamic iso) {
    final d = DateTime.tryParse('$iso');
    if (d == null) return '—';
    final diff = DateTime.now().difference(d.toLocal());
    if (diff.inMinutes < 1) return 'دلوقتي';
    return 'من ${diff.inMinutes} دقيقة';
  }
}

/// خريطة OSM بسيطة من غير أي حزمة إضافية: بلاطات tile.openstreetmap.org
/// + حساب مكان الدبابيس بإسقاط ميركاتور.
class OSMStaticMap extends StatelessWidget {
  const OSMStaticMap({
    super.key,
    required this.centerLat,
    required this.centerLng,
    required this.merchantName,
    this.courierLat,
    this.courierLng,
    this.zoom = 14,
    this.height = 230,
  });

  final double centerLat;
  final double centerLng;
  final String merchantName;
  final double? courierLat;
  final double? courierLng;
  final int zoom;
  final double height;

  static const _tile = 256.0;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: SizedBox(
        height: height,
        width: double.infinity,
        child: LayoutBuilder(builder: (context, box) {
          final cx = _worldX(centerLng, zoom) * _tile;
          final cy = _worldY(centerLat, zoom) * _tile;
          final left = cx - box.maxWidth / 2;
          final top = cy - height / 2;
          final tiles = <Widget>[];
          final firstX = (left / _tile).floor();
          final lastX = ((left + box.maxWidth) / _tile).ceil();
          final firstY = (top / _tile).floor();
          final lastY = ((top + height) / _tile).ceil();
          for (var x = firstX; x <= lastX; x++) {
            for (var y = firstY; y <= lastY; y++) {
              tiles.add(Positioned(
                left: x * _tile - left,
                top: y * _tile - top,
                width: _tile,
                height: _tile,
                child: Image.network(
                  'https://tile.openstreetmap.org/$zoom/$x/$y.png',
                  fit: BoxFit.cover,
                  gaplessPlayback: true,
                  errorBuilder: (_, __, ___) => Container(color: const Color(0xFFE9EFEC)),
                ),
              ));
            }
          }
          // دبوس واضح: دايرة بيضا بحدود ملونة + أيقونة، عشان يبان على أي خريطة.
          Widget pin(double lat, double lng, IconData icon, Color color) => Positioned(
                left: _worldX(lng, zoom) * _tile - left - 17,
                top: _worldY(lat, zoom) * _tile - top - 34,
                child: Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    shape: BoxShape.circle,
                    border: Border.all(color: color, width: 2.5),
                    boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
                  ),
                  child: Icon(icon, color: color, size: 19),
                ),
              );
          return Stack(children: [
            ...tiles,
            pin(centerLat, centerLng, Icons.storefront, const Color(0xFF0E6B57)),
            if (courierLat != null && courierLng != null)
              pin(courierLat!, courierLng!, Icons.two_wheeler, const Color(0xFFF5A524)),
            Positioned(
              left: 8,
              bottom: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xE6FFFFFF),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text('$merchantName · © OpenStreetMap', style: const TextStyle(fontSize: 10)),
              ),
            ),
          ]);
        }),
      ),
    );
  }

  static double _worldX(double lng, int z) => (lng + 180) / 360 * (1 << z);

  static double _worldY(double lat, int z) {
    final rad = lat * math.pi / 180;
    final v = (1 - math.log(math.tan(rad) + 1 / math.cos(rad)) / math.pi) / 2;
    return v * (1 << z);
  }
}
