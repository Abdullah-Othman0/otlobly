class SupabaseConfig {
  static const String url = 'https://knrungpdpcabluwhktta.supabase.co';
  static const String publishableKey = 'sb_publishable__foxZS72bnlyJMHZgybdVw_tjf0oT5t';

  static bool get isConfigured =>
      !url.contains('YOUR_SUPABASE_PROJECT_ID') &&
      !publishableKey.contains('YOUR_SUPABASE_ANON_KEY');
}
