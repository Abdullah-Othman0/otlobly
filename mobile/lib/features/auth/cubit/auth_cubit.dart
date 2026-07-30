import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/auth_repository.dart';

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
      emit(state.copyWith(status: AuthStatus.error, errorMessage: e.message));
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
      emit(state.copyWith(status: AuthStatus.error, errorMessage: e.message));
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
}
