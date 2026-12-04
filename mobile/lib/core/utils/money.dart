/// Egyptian pounds as Cairo menus print them: whole pounds, piastres only
/// when there are any. `egp(120)` → "EGP 120", `egp(12.5)` → "EGP 12.50".
String egp(num amount) {
  final whole = amount == amount.roundToDouble();
  return 'EGP ${whole ? amount.round() : amount.toStringAsFixed(2)}';
}
