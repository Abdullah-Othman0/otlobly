import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'package:mobile/core/di/injection.dart';
import 'package:mobile/main.dart';

void main() {
  testWidgets('App renders without errors', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await Injection.init();

    await tester.pumpWidget(const App());
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(MaterialApp), findsOneWidget);

    // Supabase starts a 10s periodic token-refresh timer at init; the test
    // binding fails any test that ends with a timer still pending.
    Supabase.instance.client.auth.stopAutoRefresh();
  });
}
