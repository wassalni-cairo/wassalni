import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'config.dart';

/// وصلني — تطبيق المندوب.
/// الرحلة: طلبات متاحة → قبول → استلمت من المحل → إدخال كود التسليم من العميل → تم التسليم.
const kBrand = Color(0xFF0E6B57);

void main() => runApp(const CourierApp());

class Api {
  Api(this.base);
  final String base;

  Future<dynamic> get(String path) async {
    final res = await http.get(Uri.parse('$base$path')).timeout(const Duration(seconds: 15));
    return _decode(res);
  }

  Future<dynamic> post(String path, Map<String, dynamic> body) async {
    final res = await http
        .post(Uri.parse('$base$path'),
            headers: {'Content-Type': 'application/json'}, body: jsonEncode(body))
        .timeout(const Duration(seconds: 20));
    return _decode(res);
  }

  dynamic _decode(http.Response res) {
    final text = utf8.decode(res.bodyBytes);
    final data = text.isEmpty ? <String, dynamic>{} : jsonDecode(text);
    if (res.statusCode >= 400) {
      final msg = (data is Map && data['message'] != null) ? data['message'].toString() : 'خطأ ${res.statusCode}';
      throw Exception(msg);
    }
    return data;
  }
}

class CourierApp extends StatefulWidget {
  const CourierApp({super.key});
  @override
  State<CourierApp> createState() => _CourierAppState();
}

class _CourierAppState extends State<CourierApp> {
  String? _baseUrl;

  @override
  void initState() {
    super.initState();
    AppConfig.baseUrl().then((u) => setState(() => _baseUrl = u));
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'وصلني — مندوب',
        debugShowCheckedModeBanner: false,
        locale: const Locale('ar', 'EG'),
        supportedLocales: const [Locale('ar', 'EG')],
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: ColorScheme.fromSeed(seedColor: kBrand),
          appBarTheme: const AppBarTheme(backgroundColor: kBrand, foregroundColor: Colors.white),
        ),
        builder: (c, child) => Directionality(textDirection: TextDirection.rtl, child: child!),
        home: _baseUrl == null
            ? const Scaffold(body: Center(child: CircularProgressIndicator()))
            : JobsPage(api: Api(_baseUrl!), baseUrl: _baseUrl!, onBaseUrlChanged: (u) => setState(() => _baseUrl = u)),
      );
}

class JobsPage extends StatefulWidget {
  const JobsPage({super.key, required this.api, required this.baseUrl, required this.onBaseUrlChanged});
  final Api api;
  final String baseUrl;
  final ValueChanged<String> onBaseUrlChanged;

  @override
  State<JobsPage> createState() => _JobsPageState();
}

class _JobsPageState extends State<JobsPage> {
  late Future<List<dynamic>> _orders;
  String? _error;

  // ---- إشعارات داخل التطبيق + إرسال الموقع (polling) ----
  Timer? _pollTimer;
  Timer? _locTimer;
  final List<Map<String, String>> _notes = [];
  final Map<String, String> _lastStatus = {};
  String? _activeOrder;
  int _unread = 0;
  double _lat = 29.9700;
  double _lng = 31.2550;
  static const _merchantLat = 29.9560;
  static const _merchantLng = 31.2680;

  @override
  void initState() {
    super.initState();
    _load();
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) => _poll());
    _locTimer = Timer.periodic(const Duration(seconds: 20), (_) => _sendLocation());
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _locTimer?.cancel();
    super.dispose();
  }

  /// بيجيب الطلبات ويقارنها بالحالة اللي فاتت، وبيبني إشعارات على الجديد/التغيّر.
  Future<void> _poll() async {
    try {
      final d = await widget.api.get('/orders');
      final all = (d['orders'] as List).cast<Map<String, dynamic>>();
      const mine = {'placed', 'merchant_accepted', 'preparing', 'ready_for_pickup', 'courier_assigned', 'picked_up'};
      final open = all.where((o) => mine.contains(o['status'])).toList();
      var added = 0;
      for (final o in open) {
        final num = o['orderNumber'] as String;
        final st = o['status'] as String;
        final prev = _lastStatus[num];
        if (prev == null) {
          if (_lastStatus.isNotEmpty) {
            _notes.insert(0, {'title': 'طلب جديد متاح: $num', 'time': _now(), 'kind': 'new'});
            added++;
          }
        } else if (prev != st) {
          _notes.insert(0, {'title': '$num: ${_statusLabel(st)}', 'time': _now(), 'kind': 'change'});
          added++;
        }
        _lastStatus[num] = st;
      }
      final active = open.where((o) => o['status'] == 'courier_assigned' || o['status'] == 'picked_up');
      if (added > 0) {
        SystemSound.play(SystemSoundType.alert);
        HapticFeedback.mediumImpact();
      }
      if (!mounted) return;
      setState(() {
        _activeOrder = active.isEmpty ? null : active.first['orderNumber'] as String;
        _unread += added;
        _orders = Future.value(open);
      });
    } catch (_) {}
  }

  /// بيبعت الموقع كل ٢٠ ثانية — بس لما يكون فيه طلب نشط مع المندوب.
  Future<void> _sendLocation() async {
    if (_activeOrder == null) return;
    _lat += (_merchantLat - _lat) * 0.15;
    _lng += (_merchantLng - _lng) * 0.15;
    try {
      await widget.api.post('/couriers/me/location', {
        'courierPhone': AppConfig.courierPhone,
        'lat': _lat,
        'lng': _lng,
        'accuracyM': 10,
      });
    } catch (_) {}
  }

  static String _now() {
    final n = TimeOfDay.now();
    return '${n.hour.toString().padLeft(2, '0')}:${n.minute.toString().padLeft(2, '0')}';
  }

  void _load() {
    _orders = widget.api.get('/orders').then((d) {
      final all = (d['orders'] as List).cast<Map<String, dynamic>>();
      const mine = {'placed', 'merchant_accepted', 'preparing', 'ready_for_pickup', 'courier_assigned', 'picked_up'};
      return all.where((o) => mine.contains(o['status'])).toList();
    });
  }

  Future<void> _act(Future<dynamic> Function() action, String okMessage) async {
    try {
      await action();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(okMessage)));
      setState(() { _error = null; _load(); });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  /// تأكيد التسليم من غير كود — المندوب بيسأل بس ويتأكد.
  Future<void> _confirmDelivered(String orderNumber) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تأكيد التسليم'),
        content: Text('تأكد إن الطلب $orderNumber اتسلم للعميل؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('تم التسليم')),
        ],
      ),
    );
    if (ok != true) return;
    await _act(() => widget.api.post('/orders/$orderNumber/deliver', {}), 'تم تسليم الطلب ✅');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('وصلني — مندوب'),
        actions: [
          IconButton(
            tooltip: 'الإشعارات',
            onPressed: _showNotes,
            icon: Badge(
              isLabelVisible: _unread > 0,
              label: Text('$_unread'),
              child: const Icon(Icons.notifications_outlined),
            ),
          ),
          IconButton(onPressed: () => setState(_load), icon: const Icon(Icons.refresh)),
          IconButton(onPressed: _openSettings, tooltip: 'عنوان السيرفر', icon: const Icon(Icons.settings)),
        ],
      ),
      body: FutureBuilder<List<dynamic>>(
        future: _orders,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snap.hasError) {
            return Center(child: Padding(padding: const EdgeInsets.all(24), child: Text('تعذر الاتصال\n${snap.error}', textAlign: TextAlign.center)));
          }
          final orders = snap.data ?? [];
          return ListView(
            padding: const EdgeInsets.all(12),
            children: [
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(_error!, style: const TextStyle(color: Colors.red)),
                ),
              if (orders.isEmpty) const Center(child: Padding(padding: EdgeInsets.all(40), child: Text('مفيش طلبات دلوقتي'))),
              ...orders.map((o) {
                final status = o['status'] as String;
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                        Text(o['orderNumber'] as String, style: const TextStyle(fontWeight: FontWeight.bold)),
                        Chip(label: Text(_statusLabel(status))),
                      ]),
                      const SizedBox(height: 6),
                      Text('المحل: ${o['merchantSlug']} • المنطقة: ${o['zoneCode']}'),
                      if ((o['customerName'] ?? '') != '')
                        Text('العميل: ${o['customerName']}',
                            style: const TextStyle(fontWeight: FontWeight.w600)),
                      if ((o['customerPhone'] ?? '') != '')
                        Text('تليفون: ${o['customerPhone']}', textDirection: TextDirection.ltr),
                      if ((o['address'] ?? '') != '')
                        Text('العنوان: ${o['address']}'),
                      Text('الإجمالي: ${o['total']} ج.م • التوصيل: ${o['deliveryFee']} ج.م'),
                      const SizedBox(height: 10),
                      Row(children: [
                        if (status == 'placed' || status == 'merchant_accepted' || status == 'preparing' || status == 'ready_for_pickup')
                          FilledButton(
                            onPressed: () => _act(() => widget.api.post('/orders/${o['orderNumber']}/accept', {}), 'الطلب بقى معاك'),
                            child: const Text('قبول الطلب'),
                          ),
                        if (status == 'courier_assigned')
                          FilledButton(
                            onPressed: () => _act(
                                () => widget.api.post('/orders/${o['orderNumber']}/status', {'status': 'picked_up'}),
                                'تم تسجيل استلام الطلب من المحل'),
                            child: const Text('استلمت من المحل'),
                          ),
                        if (status == 'picked_up') ...[
                          FilledButton(
                            onPressed: () => _confirmDelivered(o['orderNumber'] as String),
                            child: const Text('تأكيد التسليم'),
                          ),
                        ],
                      ]),
                    ]),
                  ),
                );
              }),
            ],
          );
        },
      ),
    );
  }

  /// تغيير عنوان السيرفر من غير إعادة بناء التطبيق.
  Future<void> _openSettings() async {
    final controller = TextEditingController(text: widget.baseUrl);
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('عنوان السيرفر'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('اكتب عنوان الـ API كامل، مثال: https://example.com/api/v1',
              style: TextStyle(fontSize: 12)),
          const SizedBox(height: 10),
          TextField(
            controller: controller,
            textDirection: TextDirection.ltr,
            decoration: const InputDecoration(border: OutlineInputBorder(), hintText: 'https://.../api/v1'),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(
            onPressed: () async {
              final err = await AppConfig.saveBaseUrl(controller.text);
              if (!ctx.mounted) return;
              if (err != null) {
                ScaffoldMessenger.of(ctx).showSnackBar(SnackBar(content: Text(err)));
                return;
              }
              Navigator.pop(ctx, true);
            },
            child: const Text('حفظ'),
          ),
        ],
      ),
    );
    if (saved == true) {
      final url = await AppConfig.baseUrl();
      widget.onBaseUrlChanged(url);
      if (mounted) setState(_load);
    }
  }

  void _showNotes() {
    setState(() => _unread = 0);
    showModalBottomSheet<void>(
      context: context,
      builder: (_) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('إشعارات المندوب', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Text('المندوب: ${AppConfig.courierPhone}',
              style: const TextStyle(fontSize: 12, color: Colors.black54)),
          Text(
              _activeOrder == null
                  ? 'مفيش طلب نشط — إرسال الموقع واقف'
                  : 'بتبعت موقعك كل ٢٠ ثانية للطلب $_activeOrder',
              style: const TextStyle(fontSize: 12, color: Colors.black54)),
          const Divider(),
          if (_notes.isEmpty) const Text('مفيش إشعارات لسه.'),
          for (final n in _notes)
            ListTile(
              dense: true,
              leading: Icon(n['kind'] == 'new' ? Icons.fiber_new : Icons.sync, size: 20),
              title: Text(n['title']!),
              subtitle: Text(n['time']!),
            ),
        ],
      ),
    );
  }

  static String _statusLabel(String s) => const {
        'placed': 'جديد',
        'merchant_accepted': 'قبله المحل',
        'preparing': 'قيد التجهيز',
        'ready_for_pickup': 'جاهز',
        'courier_assigned': 'معاك',
        'picked_up': 'استلمته',
        'delivered': 'تم التسليم',
      }[s] ?? s;
}
