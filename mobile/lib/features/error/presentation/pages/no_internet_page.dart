import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/l10n/lang_cubit.dart';

class NoInternetPage extends StatelessWidget {
  const NoInternetPage({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(40),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  decoration: BoxDecoration(
                    color: c.surfaceVariant,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.wifi_off_rounded,
                    size: 36,
                    color: c.onSurfaceVariant,
                  ),
                ).animate().fadeIn(duration: 400.ms).scale(duration: 500.ms, curve: Curves.easeOutBack),

                const SizedBox(height: 32),

                Text(
                  context.tr('مفيش نت', 'No internet connection'),
                  style: theme.textTheme.headlineMedium?.copyWith(
                    color: c.onBackground,
                    fontWeight: FontWeight.w500,
                  ),
                  textAlign: TextAlign.center,
                ).animate().fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 12),

                Text(
                  context.tr('اتأكد من الاتصال وجرب تاني. هنرجع لوحدنا أول ما النت يرجع.', "Please check your connection and try again. We'll reconnect when you're back online."),
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: c.onSurfaceVariant,
                    height: 1.7,
                  ),
                  textAlign: TextAlign.center,
                ).animate().fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 40),

                FilledButton.icon(
                  onPressed: _checkConnection,
                  icon: const Icon(Icons.refresh_rounded, size: 18),
                  label: Text(context.tr('جرب تاني', 'Try again')),
                  style: FilledButton.styleFrom(
                    backgroundColor: c.primary,
                    foregroundColor: c.onPrimary,
                    padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ).animate().fadeIn(duration: 350.ms, delay: 300.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 16),

                TextButton(
                  onPressed: () => context.go('/chat'),
                  child: Text(
                    context.tr('ارجع للشات (من غير نت)', 'Go to chat (offline)'),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: c.onSurfaceVariant,
                    ),
                  ),
                ).animate().fadeIn(duration: 350.ms, delay: 400.ms),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _checkConnection() {
  }
}
