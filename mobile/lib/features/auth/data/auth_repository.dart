import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../core/constants/supabase_config.dart';

class AuthRepository {
  final GoTrueClient? _auth;
  final SupabaseClient? _client;

  AuthRepository(this._auth, [this._client]);

  bool get _simulatorMode => _auth == null || !SupabaseConfig.isConfigured;

  Future<bool> isAuthenticated() async {
    if (_simulatorMode) return false;
    final session = _auth!.currentSession;
    return session != null && !session.isExpired;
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
      throw const AuthException('Sign up failed. Please try again.');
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
