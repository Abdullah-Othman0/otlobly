import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The app's two languages. Arabic is the default.
enum AppLang { ar, en }

/// The language in use, for code that has no [BuildContext] (cubits,
/// repositories). Widgets use `context.tr`, which also rebuilds them when
/// the language changes.
AppLang currentLang = AppLang.ar;

/// Picks the text for the language in use.
String tr(String ar, String en) => currentLang == AppLang.ar ? ar : en;

extension TrContext on BuildContext {
  /// Picks the text for the language in use and rebuilds this widget when
  /// the language changes.
  String tr(String ar, String en) =>
      Localizations.localeOf(this).languageCode == 'en' ? en : ar;

  bool get isArabic => Localizations.localeOf(this).languageCode != 'en';
}

/// Remembers the chosen language on the device.
class LangCubit extends Cubit<AppLang> {
  final SharedPreferences _preferences;
  static const _key = 'app_lang';

  LangCubit(this._preferences)
      : super(_preferences.getString(_key) == 'en' ? AppLang.en : AppLang.ar) {
    currentLang = state;
  }

  Locale get locale =>
      state == AppLang.ar ? const Locale('ar', 'EG') : const Locale('en');

  void set(AppLang lang) {
    currentLang = lang;
    _preferences.setString(_key, lang.name);
    emit(lang);
  }

  void toggle() => set(state == AppLang.ar ? AppLang.en : AppLang.ar);
}

/// A name kept in both languages (menu items, restaurants): the one for the
/// language in use, or the other when that one is empty.
String localName(String? en, String? ar) {
  final a = ar?.trim() ?? '';
  final e = en?.trim() ?? '';
  if (currentLang == AppLang.ar) return a.isNotEmpty ? a : e;
  return e.isNotEmpty ? e : a;
}
