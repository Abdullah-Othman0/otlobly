/// Base URL of the Zawq NestJS backend.
/// Prod (default): https://zawq-api.onrender.com/api/v1
/// Local dev: --dart-define=API_BASE=http://localhost:3000/api/v1
///            (Android emulator: http://10.0.2.2:3000/api/v1)
class ApiConfig {
  static const String base = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'https://zawq-api.onrender.com/api/v1',
  );

  static String get chatSessionMessages => '$base/chat/sessions';

  static Uri get health => Uri.parse('$base/health');

  /// Map tiles for the delivery pin. OSM's free tiles are fine for a pilot;
  /// ponytail: switch to a keyed provider (MapTiler, Stadia) via
  /// --dart-define=MAP_TILE_URL=... before real traffic — OSM forbids heavy use.
  static const String mapTileUrl = String.fromEnvironment(
    'MAP_TILE_URL',
    defaultValue: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  );
}
