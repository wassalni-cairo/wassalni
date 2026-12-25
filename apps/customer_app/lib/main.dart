import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'tracking.dart';
import 'config.dart';

/// وصلني — تطبيق العميل.
/// الرحلة الكاملة: تصفح المحلات → منتجات → سلة → عنوان → سعر التوصيل → تأكيد الطلب → متابعة الحالة.
const kBrand = Color(0xFF0E6B57);
const kAccent = Color(0xFFF5A524);

void main() => runApp(const WassalniApp());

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

class CartLine {
  CartLine(this.product, this.quantity, this.merchantSlug);
  final Map<String, dynamic> product;
  final String merchantSlug;
  int quantity;
  double get lineTotal => (product['price'] as num).toDouble() * quantity;
}

class WassalniApp extends StatefulWidget {
  const WassalniApp({super.key});
  @override
  State<WassalniApp> createState() => _WassalniAppState();
}

class _WassalniAppState extends State<WassalniApp> {
  String? _baseUrl;

  @override
  void initState() {
    super.initState();
    AppConfig.baseUrl().then((u) => setState(() => _baseUrl = u));
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppConfig.brandName,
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
          : HomePage(
              api: Api(_baseUrl!),
              baseUrl: _baseUrl!,
              onBaseUrlChanged: (u) => setState(() => _baseUrl = u),
            ),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key, required this.api, required this.baseUrl, required this.onBaseUrlChanged});
  final Api api;
  final String baseUrl;
  final ValueChanged<String> onBaseUrlChanged;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  late Future<List<dynamic>> _categories;
  late Future<List<dynamic>> _merchants;
  String? _category;
  final List<CartLine> _cart = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _categories = widget.api.get('/categories').then((d) => (d['categories'] as List));
    _merchants = widget.api
        .get('/merchants${_category == null ? '' : '?category=$_category'}')
        .then((d) => (d['merchants'] as List));
  }

  double get _cartTotal => _cart.fold(0, (s, l) => s + l.lineTotal);

  Future<void> _openSettings() async {
    final controller = TextEditingController(text: widget.baseUrl);
    String? error;
    final saved = await showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('عنوان السيرفر'),
          content: TextField(
            controller: controller,
            textDirection: TextDirection.ltr,
            decoration: InputDecoration(border: const OutlineInputBorder(), hintText: AppConfig.defaultBaseUrl, errorText: error),
          ),
          actions: [
            TextButton(
              onPressed: () async {
                await AppConfig.reset();
                if (ctx.mounted) Navigator.pop(ctx, AppConfig.defaultBaseUrl);
              },
              child: const Text('الافتراضي'),
            ),
            FilledButton(
              onPressed: () async {
                final err = await AppConfig.saveBaseUrl(controller.text);
                if (err != null) {
                  setDialogState(() => error = err);
                  return;
                }
                if (ctx.mounted) Navigator.pop(ctx, AppConfig.normalize(controller.text));
              },
              child: const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
    if (saved != null && saved != widget.baseUrl) {
      widget.onBaseUrlChanged(saved);
      setState(_load);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text(AppConfig.brandName),
        actions: [
          IconButton(onPressed: () => setState(_load), icon: const Icon(Icons.refresh)),
          IconButton(onPressed: _openSettings, icon: const Icon(Icons.settings)),
        ],
      ),
      floatingActionButton: _cart.isEmpty
          ? null
          : FloatingActionButton.extended(
              backgroundColor: kBrand,
              foregroundColor: Colors.white,
              onPressed: () async {
                await Navigator.push(context,
                    MaterialPageRoute(builder: (_) => CartPage(api: widget.api, cart: _cart)));
                setState(() {});
              },
              icon: const Icon(Icons.shopping_cart),
              label: Text('السلة (${_cart.fold(0, (s, l) => s + l.quantity)}) • ${_cartTotal.toStringAsFixed(2)} ج.م'),
            ),
      body: RefreshIndicator(
        onRefresh: () async => setState(_load),
        child: ListView(
          padding: const EdgeInsets.all(12),
          children: [
            FutureBuilder<List<dynamic>>(
              future: _categories,
              builder: (context, snap) {
                final cats = snap.data ?? [];
                return SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(children: [
                    Padding(
                      padding: const EdgeInsets.only(left: 6),
                      child: ChoiceChip(
                        label: const Text('الكل'),
                        selected: _category == null,
                        onSelected: (_) => setState(() { _category = null; _load(); }),
                      ),
                    ),
                    ...cats.map((c) => Padding(
                          padding: const EdgeInsets.only(left: 6),
                          child: ChoiceChip(
                            label: Text(c['nameAr'] as String),
                            selected: _category == c['slug'],
                            onSelected: (_) => setState(() { _category = c['slug'] as String; _load(); }),
                          ),
                        )),
                  ]),
                );
              },
            ),
            const SizedBox(height: 10),
            FutureBuilder<List<dynamic>>(
              future: _merchants,
              builder: (context, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
                }
                if (snap.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(children: [
                      Text('تعذر تحميل المحلات\n${snap.error}', textAlign: TextAlign.center),
                      const SizedBox(height: 8),
                      OutlinedButton(onPressed: _openSettings, child: const Text('تغيير عنوان السيرفر')),
                    ]),
                  );
                }
                final merchants = snap.data ?? [];
                if (merchants.isEmpty) return const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('مفيش محلات في التصنيف ده')));
                return Column(
                  children: merchants.map((m) {
                    return Card(
                      child: ListTile(
                        leading: const CircleAvatar(backgroundColor: Color(0xFFE6F2EE), child: Icon(Icons.store, color: kBrand)),
                        title: Text(m['nameAr'] as String),
                        subtitle: Text('${m['categoryName'] ?? ''} • ${m['isOpen'] == true ? 'مفتوح' : 'مقفول'} • ⭐ ${m['rating']}'),
                        trailing: const Icon(Icons.chevron_left),
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => MerchantPage(api: widget.api, merchant: Map<String, dynamic>.from(m), cart: _cart),
                            ),
                          );
                          setState(() {});
                        },
                      ),
                    );
                  }).toList(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class MerchantPage extends StatefulWidget {
  const MerchantPage({super.key, required this.api, required this.merchant, required this.cart});
  final Api api;
  final Map<String, dynamic> merchant;
  final List<CartLine> cart;

  @override
  State<MerchantPage> createState() => _MerchantPageState();
}

class _MerchantPageState extends State<MerchantPage> {
  late Future<List<dynamic>> _products;

  @override
  void initState() {
    super.initState();
    _products = widget.api.get('/merchants/${widget.merchant['slug']}/products').then((d) => d['products'] as List);
  }

  void _add(Map<String, dynamic> p) {
    setState(() {
      final existing = widget.cart.where((l) => l.product['id'] == p['id']).toList();
      if (existing.isNotEmpty) {
        existing.first.quantity++;
      } else {
        widget.cart.add(CartLine(p, 1, widget.merchant['slug'] as String));
      }
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('اتضاف: ${p['nameAr']}'), duration: const Duration(seconds: 1)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.merchant['nameAr'] as String)),
      body: FutureBuilder<List<dynamic>>(
        future: _products,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          if (snap.hasError) return Center(child: Text('تعذر تحميل المنتجات\n${snap.error}', textAlign: TextAlign.center));
          final products = snap.data ?? [];
          if (products.isEmpty) return const Center(child: Text('مفيش منتجات'));
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: products.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (context, i) {
              final p = products[i];
              return ListTile(
                title: Text(p['nameAr'] as String),
                subtitle: Text('${(p['price'] as num).toStringAsFixed(2)} ج.م'),
                trailing: IconButton.filledTonal(onPressed: () => _add(Map<String, dynamic>.from(p)), icon: const Icon(Icons.add)),
              );
            },
          );
        },
      ),
    );
  }
}

class CartPage extends StatefulWidget {
  const CartPage({super.key, required this.api, required this.cart});
  final Api api;
  final List<CartLine> cart;

  @override
  State<CartPage> createState() => _CartPageState();
}

class _CartPageState extends State<CartPage> {
  double get subtotal => widget.cart.fold(0, (s, l) => s + l.lineTotal);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('السلة')),
      body: widget.cart.isEmpty
          ? const Center(child: Text('السلة فاضية'))
          : ListView(
              padding: const EdgeInsets.all(12),
              children: [
                ...widget.cart.map((l) => Card(
                      child: ListTile(
                        title: Text(l.product['nameAr'] as String),
                        subtitle: Text('${(l.product['price'] as num).toStringAsFixed(2)} ج.م × ${l.quantity} = ${l.lineTotal.toStringAsFixed(2)}'),
                        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                          IconButton(onPressed: () => setState(() { if (l.quantity > 1) l.quantity--; else widget.cart.remove(l); }), icon: const Icon(Icons.remove_circle_outline)),
                          IconButton(onPressed: () => setState(() => l.quantity++), icon: const Icon(Icons.add_circle_outline)),
                        ]),
                      ),
                    )),
                const SizedBox(height: 8),
                Text('الإجمالي قبل التوصيل: ${subtotal.toStringAsFixed(2)} ج.م',
                    style: const TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => CheckoutPage(
                          api: widget.api,
                          cart: widget.cart,
                          merchantSlug: widget.cart.first.merchantSlug,
                          merchant: null,
                        ),
                      ),
                    );
                  },
                  child: const Text('متابعة للعنوان'),
                ),
              ],
            ),
    );
  }
}

class CheckoutPage extends StatefulWidget {
  const CheckoutPage({super.key, required this.api, required this.cart, required this.merchantSlug, this.merchant});
  final Api api;
  final List<CartLine> cart;
  final String merchantSlug;
  final Map<String, dynamic>? merchant;

  @override
  State<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends State<CheckoutPage> {
  final _name = TextEditingController(text: 'محمد مصطفي');
  final _phone = TextEditingController(text: '+201000000001');
  final _address = TextEditingController(text: 'شارع 9، المعادي');
  final _note = TextEditingController();
  double? _fee;
  double? _distance;
  bool _quoting = false;
  bool _placing = false;
  String? _error;

  double get subtotal => widget.cart.fold(0, (s, l) => s + l.lineTotal);

  Future<void> _quote() async {
    setState(() { _quoting = true; _error = null; });
    try {
      final merchants = await widget.api.get('/merchants');
      final list = (merchants['merchants'] as List).cast<Map<String, dynamic>>();
      final m = list.firstWhere((e) => e['slug'] == widget.merchantSlug, orElse: () => list.first);
      final res = await widget.api.post('/pricing/quote', {
        'pickup': {'lat': m['lat'], 'lng': m['lng']},
        'dropoff': {'lat': 29.9625, 'lng': 31.2585},
        'serviceType': 'merchant_order',
      });
      setState(() {
        _fee = (res['fee'] as num).toDouble();
        _distance = (res['distanceKm'] as num).toDouble();
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      setState(() => _quoting = false);
    }
  }

  Future<void> _placeOrder() async {
    setState(() { _placing = true; _error = null; });
    try {
      final items = widget.cart.map((l) => {'productId': l.product['id'], 'quantity': l.quantity}).toList();
      final order = await widget.api.post('/orders', {
        'merchantSlug': widget.merchantSlug,
        'items': items,
        'customerName': _name.text.trim(),
        'customerPhone': _phone.text.trim(),
        'address': {'line1': _address.text, 'label': 'البيت', 'lat': 29.9625, 'lng': 31.2585},
        'note': _note.text,
      });
      if (!mounted) return;
      Navigator.pushReplacement(context,
          MaterialPageRoute(builder: (_) => TrackingPage(api: widget.api, orderNumber: order['orderNumber'] as String)));
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final total = subtotal + (_fee ?? 0);
    return Scaffold(
      appBar: AppBar(title: const Text('تأكيد الطلب')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _name, decoration: const InputDecoration(labelText: 'الاسم', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            decoration: const InputDecoration(labelText: 'رقم التليفون', hintText: '+2010xxxxxxxx', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 12),
          TextField(controller: _address, decoration: const InputDecoration(labelText: 'العنوان', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          TextField(controller: _note, decoration: const InputDecoration(labelText: 'ملاحظات (اختياري)', border: OutlineInputBorder())),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('المنتجات: ${subtotal.toStringAsFixed(2)} ج.م'),
                const SizedBox(height: 4),
                Text(_fee == null ? 'التوصيل: احسب السعر أول' : 'التوصيل: ${_fee!.toStringAsFixed(2)} ج.م (${_distance!.toStringAsFixed(2)} كم)'),
                const Divider(),
                Text('الإجمالي: ${total.toStringAsFixed(2)} ج.م', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              ]),
            ),
          ),
          if (_error != null) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(_error!, style: const TextStyle(color: Colors.red))),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _quoting ? null : _quote,
            child: Text(_quoting ? 'جاري الحساب…' : 'احسب سعر التوصيل'),
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: (_fee == null || _placing) ? null : _placeOrder,
            child: Text(_placing ? 'جاري إنشاء الطلب…' : 'تأكيد الطلب'),
          ),
        ],
      ),
    );
  }
}

class OrderStatusPage extends StatefulWidget {
  const OrderStatusPage({super.key, required this.api, required this.orderNumber});
  final Api api;
  final String orderNumber;

  @override
  State<OrderStatusPage> createState() => _OrderStatusPageState();
}

class _OrderStatusPageState extends State<OrderStatusPage> {
  Map<String, dynamic>? _order;
  String? _error;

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

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    try {
      final o = await widget.api.get('/orders/${widget.orderNumber}');
      setState(() { _order = Map<String, dynamic>.from(o); _error = null; });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = _order;
    return Scaffold(
      appBar: AppBar(title: Text('طلب ${widget.orderNumber}')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
            if (o != null) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_labels[o['status']] ?? o['status'], style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    Text('المحل: ${o['merchantName']}'),
                    Text('الإجمالي: ${o['total']} ج.م (توصيل ${o['deliveryFee']})'),
                    if (o['deliveryOtp'] != null && o['status'] != 'delivered') ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: const Color(0xFFFFF4DE), borderRadius: BorderRadius.circular(10)),
                        child: Text('كود التسليم للمندوب: ${o['deliveryOtp']}',
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                      ),
                    ],
                  ]),
                ),
              ),
              const SizedBox(height: 12),
              Card(
                child: Column(
                  children: (o['items'] as List)
                      .map((i) => ListTile(
                            title: Text(i['name'] as String),
                            subtitle: Text('${i['quantity']} × ${i['unitPrice']} = ${i['lineTotal']}'),
                          ))
                      .toList(),
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: _refresh, child: const Text('تحديث الحالة')),
            ] else
              const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator())),
          ],
        ),
      ),
    );
  }
}
