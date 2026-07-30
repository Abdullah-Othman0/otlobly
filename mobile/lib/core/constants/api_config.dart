/// Base URL of the Zawq NestJS backend.
/// Dev: http://localhost:3000/api/v1
/// Prod: pass --dart-define=API_BASE=https://SERVICE.onrender.com/api/v1
class ApiConfig {
  static const String base = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'http://localhost:3000/api/v1',
  );

  static String get chatSessionMessages => '$base/chat/sessions';
}
