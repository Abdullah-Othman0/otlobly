import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/auth_repository.dart';
import '../../../core/l10n/lang_cubit.dart';

part 'auth_state.dart';

class AuthCubit extends Cubit<AuthState> {
  final AuthRepository _authRepository;
  final SharedPreferences _preferences;
  static const String _staySignedInKey = 'stay_signed_in';

  AuthCubit(this._authRepository, this._preferences)
      : super(const AuthState()) {
    _init();
  }

  Future<void> _init() async {
    emit(state.copyWith(status: AuthStatus.loading));
    var isAuthenticated = await _authRepository.isAuthenticated();
    // ponytail: supabase always persists the session; drop it on startup
    // unless the user checked "stay signed in".
    if (isAuthenticated && !(_preferences.getBool(_staySignedInKey) ?? false)) {
      await _authRepository.signOut();
      isAuthenticated = false;
    }
    emit(
      state.copyWith(
        status: isAuthenticated ? AuthStatus.authenticated : AuthStatus.unauthenticated,
      ),
    );
  }

  Future<void> signIn(String email, String password, {bool staySignedIn = false}) async {
    emit(state.copyWith(status: AuthStatus.loading, errorMessage: null));
    try {
      await _authRepository.signIn(email, password);
      await _preferences.setBool(_staySignedInKey, staySignedIn);
      emit(state.copyWith(status: AuthStatus.authenticated));
    } on AuthException catch (e) {
      emit(state.copyWith(status: AuthStatus.error, errorMessage: _arabicAuthError(e.message)));
    } catch (e) {
      emit(state.copyWith(status: AuthStatus.error, errorMessage: e.toString()));
    }
  }

  Future<void> signUp(String email, String password, {String? fullName}) async {
    emit(state.copyWith(status: AuthStatus.loading, errorMessage: null));
    try {
      await _authRepository.signUp(email, password, fullName: fullName);
      emit(state.copyWith(status: AuthStatus.authenticated));
    } on AuthException catch (e) {
      emit(state.copyWith(status: AuthStatus.error, errorMessage: _arabicAuthError(e.message)));
    } catch (e) {
      emit(state.copyWith(status: AuthStatus.error, errorMessage: e.toString()));
    }
  }

  Future<void> signOut() async {
    emit(state.copyWith(status: AuthStatus.loading));
    try {
      await _authRepository.signOut();
      await _preferences.setBool(_staySignedInKey, false);
      emit(state.copyWith(status: AuthStatus.unauthenticated));
    } catch (e) {
      emit(state.copyWith(status: AuthStatus.error, errorMessage: e.toString()));
    }
  }

  /// Supabase answers in English; the app doesn't.
  static String _arabicAuthError(String raw) {
    final m = raw.toLowerCase();
    if (m.contains('invalid login credentials')) {
      return tr('الإيميل أو الباسورد غلط.', 'Wrong email or password.');
    }
    if (m.contains('already registered') || m.contains('already been registered')) {
      return tr('الإيميل ده عليه حساب. سجل دخول بدل ما تعمل حساب جديد.', 'This email already has an account. Sign in instead.');
    }
    if (m.contains('email not confirmed')) {
      return tr('أكد الإيميل الأول من الرسالة اللي وصلتك.', 'Confirm your email first from the message we sent you.');
    }
    if (m.contains('password should be')) {
      return tr('الباسورد قصير. خليه 6 حروف على الأقل.', 'Password is too short. Use at least 6 characters.');
    }
    if (m.contains('rate limit') || m.contains('too many')) {
      return tr('محاولات كتير ورا بعض. استنى شوية وجرب تاني.', 'Too many attempts. Wait a bit and try again.');
    }
    if (m.contains('network') || m.contains('socket') || m.contains('failed host lookup')) {
      return tr('مفيش نت. اتأكد من الاتصال وجرب تاني.', 'No internet. Check your connection and try again.');
    }
    return raw;
  }
}
