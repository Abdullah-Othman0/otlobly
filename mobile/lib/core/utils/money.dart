import '../../core/l10n/lang_cubit.dart';
/// Egyptian pounds as Cairo menus print them: whole pounds, piastres only
/// when there are any. `egp(120)` → "120 جنيه" ("EGP 120" in English).
String egp(num amount) {
  final whole = amount == amount.roundToDouble();
  final n = whole ? '${amount.round()}' : amount.toStringAsFixed(2);
  return tr('$n جنيه', 'EGP $n');
}
