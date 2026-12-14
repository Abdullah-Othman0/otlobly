import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/l10n/lang_cubit.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/brand_mark.dart';
import '../../../settings/cubit/theme_cubit.dart';
import '../../cubit/chat_cubit.dart';

class ChatSidebar extends StatelessWidget {
  const ChatSidebar({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Drawer(
      backgroundColor: c.surface,
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
              child: Row(
                children: [
                  const BrandMark(size: 30),
                  const SizedBox(width: 10),
                  Text(
                    context.tr('اطلبلي', 'Otlobly'),
                    style: theme.textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: c.onBackground,
                    ),
                  ),
                  const Spacer(),
                  TextButton(
                    onPressed: () => context.read<LangCubit>().toggle(),
                    style: TextButton.styleFrom(
                      foregroundColor: c.onSurfaceVariant,
                      minimumSize: const Size(40, 40),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                    ),
                    // Names the language it switches to, in that language.
                    child: Text(context.tr('English', 'عربي')),
                  ),
                  BlocBuilder<ThemeCubit, ThemeState>(
                    builder: (context, state) {
                      return IconButton(
                        onPressed: () => context.read<ThemeCubit>().toggle(),
                        icon: Icon(
                          state.mode == ThemeMode.dark
                              ? Icons.light_mode_outlined
                              : state.mode == ThemeMode.light
                                  ? Icons.dark_mode_outlined
                                  : Icons.brightness_auto_outlined,
                          color: c.onSurfaceVariant,
                          size: 20,
                        ),
                        tooltip: context.tr('غير الثيم', 'Change theme'),
                      );
                    },
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: FilledButton.icon(
                onPressed: () {
                  context.read<ChatCubit>().startNewChat();
                  Navigator.of(context).pop();
                },
                icon: const Icon(Icons.add_rounded, size: 20),
                label: Text(context.tr('محادثة جديدة', 'New chat')),
                style: FilledButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: c.onPrimary,
                  alignment: AlignmentDirectional.centerStart,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  elevation: 0,
                ),
              ),
            ),
            const SizedBox(height: 24),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Text(
                context.tr('آخر المحادثات', 'Recent chats'),
                style: theme.textTheme.titleSmall?.copyWith(
                  color: c.textMuted,
                ),
              ),
            ),
            const SizedBox(height: 4),
            Expanded(
              child: BlocBuilder<ChatCubit, ChatState>(
                buildWhen: (previous, current) => previous.sessions != current.sessions,
                builder: (context, state) {
                  if (state.sessions.isEmpty) {
                    return Center(
                      child: Text(
                        context.tr('مفيش محادثات لسه', 'No chats yet'),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: c.textMuted,
                        ),
                      ),
                    );
                  }
                  return ListView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    itemCount: state.sessions.length,
                    itemBuilder: (context, index) {
                      final session = state.sessions[index];
                      return ListTile(
                        dense: true,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                        leading: Icon(
                          Icons.chat_bubble_outline_rounded,
                          size: 18,
                          color: c.textMuted,
                        ),
                        title: Text(
                          session.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.onSurface,
                          ),
                        ),
                        onTap: () {
                          context.read<ChatCubit>().selectSession(session.id);
                          Navigator.of(context).pop();
                        },
                      );
                    },
                  );
                },
              ),
            ),
            const Divider(height: 1),
            const SizedBox(height: 4),
            _NavItem(icon: Icons.receipt_long_outlined, label: context.tr('طلباتي', 'Orders'), route: '/orders'),
            _NavItem(icon: Icons.notifications_none_rounded, label: context.tr('الإشعارات', 'Notifications'), route: '/notifications'),
            _NavItem(icon: Icons.help_outline_rounded, label: context.tr('المساعدة', 'Help Center'), route: '/help'),
            _NavItem(icon: Icons.description_outlined, label: context.tr('الشروط والأحكام', 'Terms & Conditions'), route: '/terms'),
            const SizedBox(height: 4),
            const Divider(height: 1),
            const SizedBox(height: 4),
            _NavItem(icon: Icons.person_outline_rounded, label: context.tr('حسابي', 'Profile'), route: '/profile'),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final String route;

  const _NavItem({
    required this.icon,
    required this.label,
    required this.route,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8),
      child: ListTile(
        dense: true,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
        ),
        leading: Icon(icon, size: 20, color: c.textMuted),
        title: Text(
          label,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: c.onSurface,
          ),
        ),
        onTap: () {
          Navigator.of(context).pop();
          context.push(route);
        },
      ),
    );
  }
}
