import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/l10n/lang_cubit.dart';

class ErrorPage extends StatelessWidget {
  final String message;

  const ErrorPage({super.key, required this.message});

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
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: c.errorContainer,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.error_outline_rounded,
                    size: 32,
                    color: c.error,
                  ),
                ).animate().fadeIn(duration: 400.ms).scale(duration: 500.ms, curve: Curves.easeOutBack),

                const SizedBox(height: 32),

                Text(
                  context.tr('حصلت مشكلة', 'Something went wrong'),
                  style: theme.textTheme.headlineMedium?.copyWith(
                    color: c.onBackground,
                    fontWeight: FontWeight.w500,
                  ),
                  textAlign: TextAlign.center,
                ).animate().fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 12),

                Text(
                  message,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: c.onSurfaceVariant,
                    height: 1.7,
                  ),
                  textAlign: TextAlign.center,
                ).animate().fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 40),

                FilledButton.icon(
                  onPressed: () => context.go('/chat'),
                  icon: const Icon(Icons.chat_bubble_outline_rounded, size: 18),
                  label: Text(context.tr('ارجع للشات', 'Go to chat')),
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

                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    TextButton(
                      onPressed: () => context.go('/help'),
                      child: Text(
                        context.tr('المساعدة', 'Help Center'),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: c.primary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: () => context.go('/contact-support'),
                      child: Text(
                        context.tr('كلمنا', 'Contact support'),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: c.primary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ).animate().fadeIn(duration: 350.ms, delay: 400.ms),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
