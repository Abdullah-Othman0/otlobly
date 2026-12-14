import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../../core/constants/supabase_config.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/cubit/auth_cubit.dart';
import '../../../settings/cubit/theme_cubit.dart';
import '../../../../core/l10n/lang_cubit.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  User? get _currentUser =>
      SupabaseConfig.isConfigured ? Supabase.instance.client.auth.currentUser : null;

  /// Sign-up stores the full name in user metadata; fall back to the email.
  String get _displayName {
    final u = _currentUser;
    final name = u?.userMetadata?['full_name'] as String?;
    if (name != null && name.trim().isNotEmpty) return name.trim();
    return u?.email?.split('@').first ?? tr('ضيف', 'Guest');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      appBar: AppBar(
        title: Text(
          context.tr('حسابي', 'Profile'),
          style: theme.textTheme.headlineMedium?.copyWith(
            fontWeight: FontWeight.w500,
            color: c.onBackground,
          ),
        ),
        backgroundColor: c.background,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          onPressed: () => context.pop(),
          icon: Icon(Icons.arrow_back_ios_new_rounded, color: c.onSurface, size: 18),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        children: [
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: c.surface,
              borderRadius: BorderRadius.circular(20),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 30,
                  backgroundColor: c.primaryContainer,
                  child: Text(
                    _displayName.isEmpty ? 'Z' : _displayName[0].toUpperCase(),
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: c.primary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _displayName,
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: c.onBackground,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _currentUser?.email ?? '',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: c.secondary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ).animate().fadeIn(duration: 350.ms).slideY(begin: 0.1, end: 0),
          const SizedBox(height: 24),
          _buildAppearanceSection(),
          const SizedBox(height: 24),
          _buildLanguageSection(),
          const SizedBox(height: 24),
          _buildSection(
            title: context.tr('الحساب', 'Account'),
            items: [
              _ProfileMenuItem(
                icon: Icons.location_on_outlined,
                title: context.tr('بيانات التوصيل', 'Delivery details'),
                subtitle: context.tr('المكان والتليفون والعنوان', 'Location, phone and address'),
                onTap: () => context.push('/delivery-details'),
              ),
              _ProfileMenuItem(
                icon: Icons.restaurant_menu_rounded,
                title: context.tr('ذوقك في الأكل', 'Your taste'),
                subtitle: context.tr('الأكل اللي بتحبه والحساسية', 'Food you like and allergies'),
                onTap: () {},
              ),
              _ProfileMenuItem(
                icon: Icons.notifications_outlined,
                title: context.tr('الإشعارات', 'Notifications'),
                subtitle: context.tr('إشعارات التليفون والإيميل', 'Phone and email notifications'),
                onTap: () => context.push('/notifications'),
              ),
            ],
          ),
          const SizedBox(height: 24),
          _buildSection(
            title: context.tr('المساعدة', 'Help'),
            items: [
              _ProfileMenuItem(
                icon: Icons.help_outline_rounded,
                title: context.tr('أسئلة شائعة', 'FAQ'),
                subtitle: context.tr('إزاي تطلب وتتابع', 'How to order and track'),
                onTap: () => context.push('/help'),
              ),
              _ProfileMenuItem(
                icon: Icons.contact_support_outlined,
                title: context.tr('كلمنا', 'Contact us'),
                subtitle: context.tr('شات أو إيميل أو تليفون', 'Chat, email or phone'),
                onTap: () => context.push('/contact-support'),
              ),
              _ProfileMenuItem(
                icon: Icons.description_outlined,
                title: context.tr('الشروط والأحكام', 'Terms & Conditions'),
                subtitle: context.tr('الاتفاقيات القانونية', 'Legal agreements'),
                onTap: () => context.push('/terms'),
              ),
            ],
          ),
          const SizedBox(height: 32),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: () async {
                await context.read<AuthCubit>().signOut();
                if (context.mounted) context.go('/login');
              },
              style: OutlinedButton.styleFrom(
                foregroundColor: c.error,
                side: BorderSide(color: c.error.withValues(alpha: 0.3), width: 1),
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: Text(
                context.tr('تسجيل خروج', 'Sign out'),
                style: theme.textTheme.labelLarge?.copyWith(
                  color: c.error,
                ),
              ),
            ),
          ).animate().fadeIn(duration: 350.ms, delay: 400.ms),
          const SizedBox(height: 40),
          Text(
            context.tr('اطلبلي v1.0.0', 'Otlobly v1.0.0'),
            textAlign: TextAlign.center,
            style: theme.textTheme.bodySmall?.copyWith(
              color: c.onSurfaceVariant.withValues(alpha: 0.5),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAppearanceSection() {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.tr('المظهر', 'Appearance'),
          style: theme.textTheme.labelMedium?.copyWith(
            color: c.onSurfaceVariant,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.05,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
          ),
          child: BlocBuilder<ThemeCubit, ThemeState>(
            builder: (context, state) {
              return Column(
                children: ThemeMode.values.map((mode) {
                  final isLast = mode == ThemeMode.values.last;
                  final isSelected = state.mode == mode;
                  final label = switch (mode) {
                    ThemeMode.system => context.tr('زي التليفون', 'System'),
                    ThemeMode.light => context.tr('فاتح', 'Light'),
                    ThemeMode.dark => context.tr('غامق', 'Dark'),
                  };
                  final icon = switch (mode) {
                    ThemeMode.system => Icons.brightness_auto_outlined,
                    ThemeMode.light => Icons.light_mode_outlined,
                    ThemeMode.dark => Icons.dark_mode_outlined,
                  };
                  return Column(
                    children: [
                      ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
                        leading: Icon(icon, color: c.onSurfaceVariant, size: 20),
                        title: Text(
                          label,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.onBackground,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        trailing: isSelected
                            ? Icon(Icons.check_circle, color: c.primary, size: 20)
                            : null,
                        onTap: () => context.read<ThemeCubit>().setMode(mode),
                      ),
                      if (!isLast)
                        Padding(
                          padding: const EdgeInsetsDirectional.only(start: 56),
                          child: Container(height: 1, color: c.outlineVariant),
                        ),
                    ],
                  );
                }).toList(),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildLanguageSection() {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.tr('اللغة', 'Language'),
          style: theme.textTheme.labelMedium?.copyWith(
            color: c.onSurfaceVariant,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.05,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
          ),
          child: BlocBuilder<LangCubit, AppLang>(
            builder: (context, lang) {
              // Each language is named in itself, so it can be found from
              // either side.
              const options = [(AppLang.ar, 'عربي'), (AppLang.en, 'English')];
              return Column(
                children: [
                  for (final (value, label) in options) ...[
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
                      leading: Icon(Icons.translate_rounded, color: c.onSurfaceVariant, size: 20),
                      title: Text(
                        label,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: c.onBackground,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      trailing: lang == value
                          ? Icon(Icons.check_circle, color: c.primary, size: 20)
                          : null,
                      onTap: () => context.read<LangCubit>().set(value),
                    ),
                    if (value != options.last.$1)
                      Padding(
                        padding: const EdgeInsetsDirectional.only(start: 56),
                        child: Container(height: 1, color: c.outlineVariant),
                      ),
                  ],
                ],
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildSection({
    required String title,
    required List<_ProfileMenuItem> items,
  }) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: theme.textTheme.labelMedium?.copyWith(
            color: c.onSurfaceVariant,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.05,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            children: items.asMap().entries.map((entry) {
              final index = entry.key;
              final item = entry.value;
              final isLast = index == items.length - 1;
              return Column(
                children: [
                  ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
                    leading: Icon(item.icon, color: c.onSurfaceVariant, size: 20),
                    title: Text(
                      item.title,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: c.onBackground,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    subtitle: Text(
                      item.subtitle,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: c.onSurfaceVariant,
                      ),
                    ),
                    trailing: Icon(
                      Icons.chevron_right_rounded,
                      color: c.onSurfaceVariant.withValues(alpha: 0.5),
                      size: 20,
                    ),
                    onTap: item.onTap,
                  ),
                  if (!isLast)
                    Padding(
                      padding: const EdgeInsets.only(left: 56),
                      child: Container(height: 1, color: c.outlineVariant),
                    ),
                ],
              );
            }).toList(),
          ),
        ),
      ],
    );
  }
}

class _ProfileMenuItem {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _ProfileMenuItem({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
}
