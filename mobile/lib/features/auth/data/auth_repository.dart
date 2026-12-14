import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../core/constants/supabase_config.dart';
import '../../../core/l10n/lang_cubit.dart';

class AuthRepository {
  final GoTrueClient? _auth;
  final SupabaseClient? _client;

  AuthRepository(this._auth, [this._client]);

  bool get _simulatorMode => _auth == null || !SupabaseConfig.isConfigured;

  Future<bool> isAuthenticated() async {
    if (_simulatorMode) return false;
    final session = _auth!.currentSession;
    if (session == null) return false;
    if (!session.isExpired) return true;
    // The access token lives an hour; the refresh token is what keeps someone
    // signed in. Treating an expired access token as signed out logged people
    // out every time they opened the app after an hour away.
    try {
      final refreshed = await _auth.refreshSession();
      return refreshed.session != null;
    } catch (_) {
      return false;
    }
  }

  Future<void> signIn(String email, String password) async {
    if (_simulatorMode) return;
    await _auth!.signInWithPassword(email: email, password: password);
    await _ensureUserRow();
  }

  Future<void> signUp(String email, String password, {String? fullName}) async {
    if (_simulatorMode) return;
    final response = await _auth!.signUp(
      email: email,
      password: password,
      data: fullName != null ? {'full_name': fullName} : null,
    );
    if (response.user == null) {
      throw AuthException(tr('مقدرتش أعمل الحساب. جرب تاني.', "I couldn't create the account. Try again."));
    }
    await _ensureUserRow(fullName: fullName);
  }

  Future<void> signOut() async {
    if (_simulatorMode) return;
    await _auth!.signOut();
  }

  Future<void> _ensureUserRow({String? fullName}) async {
    final c = _client;
    final u = _auth?.currentUser;
    if (c == null || u == null) return;
    await c.from('users').upsert({
      'id': u.id,
      'email': u.email,
      'name': fullName ?? u.userMetadata?['full_name'] ?? u.email?.split('@').first,
    });
  }
}
