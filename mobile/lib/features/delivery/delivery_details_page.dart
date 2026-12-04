import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/constants/api_config.dart';
import '../../core/constants/supabase_config.dart';

/// Where to deliver. The customer pans the map under a fixed centre pin; the
/// phone's own GPS fix is saved next to it so the restaurant can be warned
/// when the two disagree (ordering "from home" while standing elsewhere).
///
/// Pops `true` once saved, so the chat can retry the turn that needed it.
class DeliveryDetailsPage extends StatefulWidget {
  const DeliveryDetailsPage({super.key});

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
      _snack('Turn on location to use your current position.');
      return;
    }
    _map.move(LatLng(pos.latitude, pos.longitude), 17);
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final client = _client;
    if (client == null) {
      _snack('Delivery needs a live connection. Try again later.');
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
      _snack(_friendly(e.message));
    } catch (_) {
      _snack('Could not save. Check your connection and try again.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _friendly(String raw) {
    if (raw.contains('outside service area')) {
      return 'That pin is outside Greater Cairo. Move it to where you are.';
    }
    if (raw.contains('invalid phone')) return 'Check the phone number.';
    if (raw.contains('address required')) return 'Add the street and building.';
    return 'Could not save: $raw';
  }

  void _snack(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Delivery location')),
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
                        Positioned(
                          right: 12,
                          bottom: 32,
                          child: FloatingActionButton.small(
                            heroTag: 'locate',
                            tooltip: 'Use my location',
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
                          'Move the map so the pin sits on your door. The rider follows the pin.',
                          style: theme.textTheme.bodySmall,
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _phone,
                          keyboardType: TextInputType.phone,
                          autofillHints: const [AutofillHints.telephoneNumber],
                          decoration: const InputDecoration(
                            labelText: 'Phone',
                            hintText: '01xxxxxxxxx',
                            prefixIcon: Icon(Icons.phone_outlined),
                          ),
                          validator: (v) {
                            final digits = (v ?? '').replaceAll(' ', '');
                            return RegExp(r'^\+?[0-9]{8,15}$').hasMatch(digits)
                                ? null
                                : 'Enter a phone number the rider can call';
                          },
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _line,
                          textCapitalization: TextCapitalization.words,
                          decoration: const InputDecoration(
                            labelText: 'Street and building',
                            prefixIcon: Icon(Icons.home_outlined),
                          ),
                          validator: (v) => (v ?? '').trim().isEmpty
                              ? 'Add the street and building'
                              : null,
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: TextFormField(
                                controller: _floor,
                                decoration:
                                    const InputDecoration(labelText: 'Floor'),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: TextFormField(
                                controller: _apartment,
                                decoration: const InputDecoration(
                                  labelText: 'Apartment',
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _landmark,
                          decoration: const InputDecoration(
                            labelText: 'Landmark (optional)',
                            hintText: 'Next to the pharmacy, blue gate…',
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
                              : const Text('Save delivery location'),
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
