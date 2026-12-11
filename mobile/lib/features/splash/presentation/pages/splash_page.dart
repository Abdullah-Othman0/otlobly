import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/constants/supabase_config.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/cubit/auth_cubit.dart';
import '../../../onboarding/presentation/pages/onboarding_page.dart';
import '../../../onboarding/presentation/pages/taste_onboarding_page.dart';

class SplashPage extends StatefulWidget {
  const SplashPage({super.key});

  @override
  State<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends State<SplashPage> with TickerProviderStateMixin {
  late final AnimationController _logoController;
  late final AnimationController _textController;
  late final AnimationController _progressController;
  bool _navigationDone = false;

  @override
  void initState() {
    super.initState();
    _logoController = AnimationController(
      duration: const Duration(milliseconds: 900),
      vsync: this,
    );
    _textController = AnimationController(
      duration: const Duration(milliseconds: 700),
      vsync: this,
    );
    _progressController = AnimationController(
      duration: const Duration(milliseconds: 1400),
      vsync: this,
    );

    _startAnimationSequence();
  }

  Future<void> _startAnimationSequence() async {
    await _logoController.forward();
    await _textController.forward();
    await _progressController.forward();

    if (!mounted) return;
    _maybeNavigate(context.read<AuthCubit>().state);
  }

  Future<void> _maybeNavigate(AuthState state) async {
    if (_navigationDone) return;
    if (state.status == AuthStatus.loading) return;
    _navigationDone = true;

    if (state.status == AuthStatus.authenticated) {
      final prefs = await SharedPreferences.getInstance();
      final tasteDone = prefs.getBool(TasteOnboardingPage.prefsKey) ?? false;
      if (!mounted) return;
      context.go(tasteDone ? '/chat' : '/taste-onboarding');
    } else {
      final prefs = await SharedPreferences.getInstance();
      final introSeen = prefs.getBool(OnboardingPage.seenKey) ?? false;
      if (!mounted) return;
      context.go(introSeen ? '/login' : '/onboarding');
    }
  }

  @override
  void dispose() {
    _logoController.dispose();
    _textController.dispose();
    _progressController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return BlocListener<AuthCubit, AuthState>(
      listenWhen: (previous, current) => previous.status != current.status,
      listener: (context, state) => _maybeNavigate(state),
      child: Scaffold(
        backgroundColor: c.background,
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedBuilder(
                animation: _logoController,
                builder: (context, child) {
                  return Transform.scale(
                    scale: _logoController.value,
                    child: Container(
                      width: 64,
                      height: 64,
                      decoration: BoxDecoration(
                        color: c.primary,
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Center(
                        child: Icon(
                          Icons.restaurant_menu_rounded,
                          color: c.onPrimary,
                          size: 30,
                        ),
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 32),
              AnimatedBuilder(
                animation: _textController,
                builder: (context, child) {
                  return Opacity(
                    opacity: _textController.value,
                    child: Transform.translate(
                      offset: Offset(0, 16 * (1 - _textController.value)),
                      child: Column(
                        children: [
                          Text(
                            'اطلبلي',
                            style: theme.textTheme.displayMedium?.copyWith(
                              fontWeight: FontWeight.w500,
                              color: c.onBackground,
                              letterSpacing: -0.03,
                            ),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            'Your AI food concierge',
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 64),
              AnimatedBuilder(
                animation: _progressController,
                builder: (context, child) {
                  return SizedBox(
                    width: 160,
                    child: Column(
                      children: [
                        LinearProgressIndicator(
                          value: _progressController.value,
                          backgroundColor: c.outlineVariant,
                          valueColor: AlwaysStoppedAnimation<Color>(c.primary),
                          minHeight: 2,
                          borderRadius: BorderRadius.circular(1),
                        ),
                        const SizedBox(height: 16),
                        Text(
                          'Loading your experience...',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.onSurfaceVariant.withValues(alpha: 0.6),
                          ),
                        ),
                        if (!SupabaseConfig.isConfigured)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: Text(
                              'Simulator mode',
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: c.secondary,
                              ),
                            ),
                          ),
                      ],
                    ),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
