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
}
