import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../../../core/theme/app_colors.dart';

class LoadingPage extends StatelessWidget {
  final String message;

  const LoadingPage({super.key, required this.message});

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
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    color: c.primaryContainer,
                    shape: BoxShape.circle,
                  ),
                  child: Center(
                    child: SizedBox(
                      width: 24,
                      height: 24,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        valueColor: AlwaysStoppedAnimation<Color>(c.primary),
                      ),
                    ),
                  ),
                ).animate().fadeIn(duration: 400.ms).scale(duration: 500.ms, curve: Curves.easeOutBack),

                const SizedBox(height: 32),

                Text(
                  message,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: c.onSurfaceVariant,
                    height: 1.7,
                  ),
                  textAlign: TextAlign.center,
                ).animate().fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.15, end: 0),

                const SizedBox(height: 20),

                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(3, (index) {
                    return AnimatedContainer(
                      duration: const Duration(milliseconds: 600),
                      curve: Curves.easeInOut,
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: c.primary.withValues(alpha: 0.3),
                        shape: BoxShape.circle,
                      ),
                    ).animate(onPlay: (controller) => controller.repeat(reverse: true))
                        .fadeIn(duration: 600.ms, delay: Duration(milliseconds: index * 200))
                        .scale(duration: 600.ms, delay: Duration(milliseconds: index * 200), begin: const Offset(1, 1), end: const Offset(0.5, 0.5));
                  }),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
