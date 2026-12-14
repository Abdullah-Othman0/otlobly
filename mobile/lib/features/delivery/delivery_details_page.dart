import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/constants/api_config.dart';
import '../../core/constants/supabase_config.dart';
import '../../core/l10n/lang_cubit.dart';

/// Where to deliver. The customer pans the map under a fixed centre pin; the
/// phone's own GPS fix is saved next to it so the restaurant can be warned
/// when the two disagree (ordering "from home" while standing elsewhere).
///
/// Pops `true` once saved, so the chat can retry the turn that needed it.
///
/// [pinOnly]: opened from a search, before any dish. Only the pin is required
/// then; phone and address can wait until the customer places an order.
class DeliveryDetailsPage extends StatefulWidget {
  const DeliveryDetailsPage({super.key, this.pinOnly = false});

  final bool pinOnly;

  @override
  State<DeliveryDetailsPage> createState() => _DeliveryDetailsPageState();
}

class _DeliveryDetailsPageState extends State<DeliveryDetailsPage> {
  // Downtown Cairo: only used when there is no saved pin and no GPS.
  static const _cairo = LatLng(30.0444, 31.2357);

  final _map = MapController();
  final _form = GlobalKey<FormState>();
  final _phone = TextEditingController();
  final _line = TextEditingController();
  final _floor = TextEditingController();
  final _apartment = TextEditingController();
  final _landmark = TextEditingController();

  LatLng? _start;
  Position? _gps;
  bool _locating = false;
  bool _saving = false;
  late bool _pinOnly = widget.pinOnly;

  SupabaseClient? get _client =>
      SupabaseConfig.isConfigured ? Supabase.instance.client : null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_phone, _line, _floor, _apartment, _landmark]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    LatLng? saved;
    try {
      final rows = await _client?.rpc('my_delivery_details') as List?;
      final row = rows != null && rows.isNotEmpty
          ? Map<String, dynamic>.from(rows.first as Map)
          : null;
      if (row != null) {
        _phone.text = row['phone'] as String? ?? '';
        _line.text = row['address_line'] as String? ?? '';
        _floor.text = row['address_floor'] as String? ?? '';
        _apartment.text = row['address_apartment'] as String? ?? '';
        _landmark.text = row['address_landmark'] as String? ?? '';
        if (row['lat'] != null && row['lng'] != null) {
          saved = LatLng(
            (row['lat'] as num).toDouble(),
            (row['lng'] as num).toDouble(),
          );
        }
      }
    } catch (_) {
      // First time, or offline: start from GPS instead.
    }
    final gps = await _locate();
    if (!mounted) return;
    setState(() {
      _start = saved ??
          (gps != null ? LatLng(gps.latitude, gps.longitude) : _cairo);
    });
  }

  /// Null when permission is refused or there is no fix; the map still works.
  Future<Position?> _locate() async {
    setState(() => _locating = true);
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return null;
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      _gps = pos;
      return pos;
    } catch (_) {
      return null;
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _recenter() async {
    final pos = await _locate();
    if (!mounted) return;
    if (pos == null) {
      _snack(context.tr('شغل الموقع عشان أحدد مكانك.', 'Turn on location so I can find you.'));
      return;
    }
    _map.move(LatLng(pos.latitude, pos.longitude), 17);
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final client = _client;
    if (client == null) {
      _snack(context.tr('محتاج نت عشان أحفظ المكان. جرب تاني.', 'I need internet to save the location. Try again.'));
      return;
    }
    final pin = _map.camera.center;
    setState(() => _saving = true);
    try {
      await client.rpc('set_delivery_details', params: {
        'p_lat': pin.latitude,
        'p_lng': pin.longitude,
        'p_gps_lat': _gps?.latitude,
        'p_gps_lng': _gps?.longitude,
        'p_gps_accuracy_m': _gps?.accuracy,
        'p_gps_mocked': _gps?.isMocked ?? false,
        'p_phone': _phone.text.trim(),
        'p_address_line': _line.text.trim(),
        'p_floor': _floor.text.trim(),
        'p_apartment': _apartment.text.trim(),
        'p_landmark': _landmark.text.trim(),
      });
      if (mounted) context.pop(true);
    } on PostgrestException catch (e) {
      // A server that still insists on phone and address: show those fields.
      if (_pinOnly &&
          (e.message.contains('invalid phone') ||
              e.message.contains('address required'))) {
        setState(() => _pinOnly = false);
        _snack(context.tr('محتاج رقمك وعنوانك كمان عشان أحفظ المكان.', 'I also need your phone and address to save the location.'));
        return;
      }
      _snack(_friendly(e.message));
    } catch (_) {
      _snack(context.tr('مقدرتش أحفظ. اتأكد من النت وجرب تاني.', "I couldn't save. Check your connection and try again."));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _friendly(String raw) {
    if (raw.contains('outside service area')) {
      return tr('المكان ده برة القاهرة الكبرى. حرك الدبوس لمكانك.', 'That spot is outside Greater Cairo. Move the pin to where you are.');
    }
    if (raw.contains('invalid phone')) return tr('راجع رقم التليفون.', 'Check the phone number.');
    if (raw.contains('address required')) return tr('اكتب الشارع ورقم العمارة.', 'Enter the street and building number.');
    return tr('مقدرتش أحفظ: $raw', "Couldn't save: $raw");
  }

  void _snack(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('مكان التوصيل', 'Delivery location'))),
      body: _start == null
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _form,
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  SizedBox(
                    height: 300,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        FlutterMap(
                          mapController: _map,
                          options: MapOptions(
                            initialCenter: _start!,
                            initialZoom: 17,
                            minZoom: 10,
                            maxZoom: 19,
                          ),
                          children: [
                            TileLayer(
                              urlTemplate: ApiConfig.mapTileUrl,
                              userAgentPackageName: 'com.otlobly.mobile',
                            ),
                            const SimpleAttributionWidget(
                              source: Text('OpenStreetMap contributors'),
                            ),
                          ],
                        ),
                        // The pin stays put; the map moves under it.
                        IgnorePointer(
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 40),
                            child: Icon(
                              Icons.location_pin,
                              size: 48,
                              color: theme.colorScheme.primary,
                            ),
                          ),
                        ),
                        PositionedDirectional(
                          end: 12,
                          bottom: 32,
                          child: FloatingActionButton.small(
                            heroTag: 'locate',
                            tooltip: context.tr('استخدم موقعي', 'Use my location'),
                            onPressed: _locating ? null : _recenter,
                            child: _locating
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Icon(Icons.my_location),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          _pinOnly
                              ? context.tr('حرك الخريطة لحد ما الدبوس ييجي على مكانك عشان أوريك المطاعم اللي بتوصلك. الرقم والعنوان تقدر تكتبهم وقت الطلب.', 'Move the map until the pin is on your spot so I can show restaurants that deliver to you. You can add your phone and address when you order.')
                              : context.tr('حرك الخريطة لحد ما الدبوس ييجي على بابك. المندوب هيمشي على الدبوس.', 'Move the map until the pin is on your door. The rider follows the pin.'),
                          style: theme.textTheme.bodySmall,
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _phone,
                          keyboardType: TextInputType.phone,
                          autofillHints: const [AutofillHints.telephoneNumber],
                          decoration: InputDecoration(
                            labelText: _pinOnly ? context.tr('رقم التليفون (اختياري دلوقتي)', 'Phone number (optional for now)') : context.tr('رقم التليفون', 'Phone number'),
                            hintText: '01xxxxxxxxx',
                            prefixIcon: Icon(Icons.phone_outlined),
                          ),
                          validator: (v) {
                            final digits = (v ?? '').replaceAll(' ', '');
                            if (_pinOnly && digits.isEmpty) return null;
                            return RegExp(r'^\+?[0-9]{8,15}$').hasMatch(digits)
                                ? null
                                : context.tr('اكتب رقم المندوب يقدر يكلمك عليه', 'Enter a number the rider can call'); 
                          },
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _line,
                          textCapitalization: TextCapitalization.words,
                          decoration: InputDecoration(
                            labelText: _pinOnly
                                ? context.tr('الشارع والعمارة (اختياري دلوقتي)', 'Street and building (optional for now)')
                                : context.tr('الشارع والعمارة', 'Street and building'),
                            prefixIcon: Icon(Icons.home_outlined),
                          ),
                          validator: (v) => !_pinOnly && (v ?? '').trim().isEmpty
                              ? context.tr('اكتب الشارع ورقم العمارة', 'Enter the street and building number')
                              : null,
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: TextFormField(
                                controller: _floor,
                                decoration:
                                    InputDecoration(labelText: context.tr('الدور', 'Floor')),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: TextFormField(
                                controller: _apartment,
                                decoration: InputDecoration(
                                  labelText: context.tr('الشقة', 'Apartment'),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _landmark,
                          decoration: InputDecoration(
                            labelText: context.tr('علامة مميزة (اختياري)', 'Landmark (optional)'),
                            hintText: context.tr('جنب الصيدلية، البوابة الزرقا…', 'Next to the pharmacy, blue gate…'),
                            prefixIcon: Icon(Icons.flag_outlined),
                          ),
                        ),
                        const SizedBox(height: 24),
                        FilledButton(
                          onPressed: _saving ? null : _save,
                          child: _saving
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : Text(_pinOnly ? context.tr('احفظ المكان', 'Save location') : context.tr('احفظ بيانات التوصيل', 'Save delivery details')),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
