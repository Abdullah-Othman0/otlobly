import 'dart:async';

import 'package:geolocator/geolocator.dart';

/// Where the customer is, for distance ranking on the server.
///
/// Two rules shape everything here:
///
/// 1. **It never blocks a message.** [coordinates] reads the cache and returns
///    immediately; a fix that is missing or stale is refreshed in the
///    background for the next turn. A GPS lock can take seconds, and the
///    customer waiting on "I want koshari" must not pay for it. The cost is
///    that the very first search of a cold install ranks without distance.
/// 2. **Refusing is a valid answer.** No permission, no GPS, airplane mode —
///    all return null, the server leaves the distance term neutral, and
///    recommendations still work. Nothing in the app is gated on location.
class LocationService {
  /// Cairo traffic makes a five-minute-old fix as good as a fresh one, and
  /// re-fixing per message would be a battery complaint in the store reviews.
  static const _maxAge = Duration(minutes: 5);

  /// Ranking cares about kilometres, not metres, so a coarse fix is both
  /// enough and much cheaper — and it is the one iOS grants under "precise
  /// location: off" without a second dialog.
  static const _accuracy = LocationAccuracy.low;
  static const _fixTimeout = Duration(seconds: 20);

  ({double lat, double lng})? _fix;
  DateTime? _fixedAt;

  /// Set once the customer says no. Re-prompting every message is the fastest
  /// way to get uninstalled, and the OS stops showing the dialog anyway.
  bool _refused = false;
  Future<void>? _inFlight;

  bool get _stale =>
      _fixedAt == null || DateTime.now().difference(_fixedAt!) > _maxAge;

  /// Called while the chat screen loads. Only warms an already-granted
  /// permission — it must not raise the system dialog, because a prompt with
  /// no context attached is both a poor experience and an App Store review
  /// rejection. The ask happens on the first send instead, right after they
  /// have said what they want to eat.
  Future<void> prime() async {
    final permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.always ||
        permission == LocationPermission.whileInUse) {
      await _refresh();
    }
  }

  /// The last known coordinates, or null. Returns whatever is cached without
  /// waiting, and kicks off a refresh when the cache is stale or empty.
  ({double lat, double lng})? coordinates() {
    if (_stale) unawaited(_refresh());
    return _fix;
  }

  Future<void> _refresh() {
    // A slow fix must not stack up one request per message.
    return _inFlight ??= _doRefresh().whenComplete(() => _inFlight = null);
  }

  Future<void> _doRefresh() async {
    if (_refused) return;
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return;
      if (!await _granted()) return;

      // Last known is instant and usually good enough; a live fix only pays
      // for itself when the device has none.
      final known = await Geolocator.getLastKnownPosition();
      final position = known ??
          await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: _accuracy,
              timeLimit: _fixTimeout,
            ),
          );
      _fix = (lat: position.latitude, lng: position.longitude);
      _fixedAt = DateTime.now();
    } catch (_) {
      // Timeout, no hardware, platform quirk — ranking falls back to neutral
      // distance. Never surfaces to the customer.
    }
  }

  Future<bool> _granted() async {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      // Latched for this launch only — the service is a singleton and nothing
      // is persisted, so a customer who changes their mind in Settings is
      // picked up on the next app start.
      _refused = true;
      return false;
    }
    return true;
  }
}
