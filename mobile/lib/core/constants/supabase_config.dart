class SupabaseConfig {
  // Override for staging/local: --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_KEY=...
  static const String url = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://knrungpdpcabluwhktta.supabase.co',
  );
  static const String publishableKey = String.fromEnvironment(
    'SUPABASE_KEY',
    defaultValue: 'sb_publishable__foxZS72bnlyJMHZgybdVw_tjf0oT5t',
  );

  static bool get isConfigured =>
      !url.contains('YOUR_SUPABASE_PROJECT_ID') &&
      !publishableKey.contains('YOUR_SUPABASE_ANON_KEY');
}
