import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/chat/presentation/widgets/typing_indicator.dart';

void main() {
  testWidgets('thinks first, then shows the typing dots', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light,
      home: const Scaffold(body: TypingIndicator()),
    ));
    expect(find.byKey(const ValueKey('thinking')), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.byKey(const ValueKey('dots')), findsOneWidget);
    expect(find.byKey(const ValueKey('thinking')), findsNothing);
  });
}
