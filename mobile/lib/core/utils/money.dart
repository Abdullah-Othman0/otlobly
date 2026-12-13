/// Egyptian pounds as Cairo menus print them: whole pounds, piastres only
/// when there are any. `egp(120)` → "120 جنيه", `egp(12.5)` → "12.50 جنيه".
String egp(num amount) {
  final whole = amount == amount.roundToDouble();
  return '${whole ? amount.round() : amount.toStringAsFixed(2)} جنيه';
}
