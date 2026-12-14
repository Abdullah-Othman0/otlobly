import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/brand_mark.dart';
import '../../../../core/l10n/lang_cubit.dart';

class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Column(
      children: [
        const BrandMark(size: 56),
        const SizedBox(height: 16),
        Text(
          context.tr('اطلبلي', 'Otlobly'),
          style: theme.textTheme.displaySmall?.copyWith(
            fontWeight: FontWeight.w700,
            color: c.onBackground,
            letterSpacing: -0.03,
          ),
        ),
      ],
    );
  }
}
