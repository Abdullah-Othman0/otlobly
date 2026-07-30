import 'package:equatable/equatable.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'theme_state.dart';

class ThemeCubit extends Cubit<ThemeState> {
  final SharedPreferences _preferences;
  static const _key = 'theme_mode';

  ThemeCubit(this._preferences) : super(const ThemeState()) {
    final saved = _preferences.getString(_key);
    if (saved != null) {
      emit(state.copyWith(mode: ThemeMode.values.firstWhere(
        (m) => m.name == saved,
        orElse: () => ThemeMode.system,
      )));
    }
  }

  void setMode(ThemeMode mode) {
    emit(state.copyWith(mode: mode));
    _preferences.setString(_key, mode.name);
  }

  void toggle() {
    const modes = ThemeMode.values;
    final next = modes[(state.mode.index + 1) % modes.length];
    setMode(next);
  }
}
