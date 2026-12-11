import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';

class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Column(
      children: [
        Container(
          width: 56,
          height: 56,
          decoration: BoxDecoration(
            color: c.primary,
            borderRadius: BorderRadius.circular(16),
          ),
          child: const Center(
            child: Icon(
              Icons.restaurant_menu_rounded,
              color: Color(0xFFFFFFFF),
              size: 28,
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'اطلبلي',
          style: theme.textTheme.displaySmall?.copyWith(
            fontWeight: FontWeight.w500,
            color: c.onBackground,
            letterSpacing: -0.03,
          ),
        ),
      ],
    );
  }
}
