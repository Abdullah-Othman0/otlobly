import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/constants/supabase_config.dart';
import '../../../../core/theme/app_colors.dart';
import '../../cubit/auth_cubit.dart';
import '../widgets/auth_header.dart';
import '../../../../core/l10n/lang_cubit.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _staySignedIn = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) return;
    await context.read<AuthCubit>().signIn(
          _emailController.text.trim(),
          _passwordController.text,
          staySignedIn: _staySignedIn,
        );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight: MediaQuery.of(context).size.height -
                  MediaQuery.of(context).padding.top -
                  MediaQuery.of(context).padding.bottom,
            ),
            child: IntrinsicHeight(
              child: BlocListener<AuthCubit, AuthState>(
                listener: (context, state) async {
                  if (state.status == AuthStatus.authenticated) {
                    final prefs = await SharedPreferences.getInstance();
                    final done = prefs.getBool('taste_onboarding_done') ?? false;
                    if (!context.mounted) return;
                    context.go(done ? '/chat' : '/taste-onboarding');
                  } else if (state.status == AuthStatus.error) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(state.errorMessage ?? context.tr('معرفناش ندخلك، جرب تاني', "We couldn't sign you in. Try again.")),
                        behavior: SnackBarBehavior.floating,
                        backgroundColor: c.error,
                      ),
                    );
                  }
                },
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SizedBox(height: 40),
                    const AuthHeader()
                        .animate()
                        .fadeIn(duration: 350.ms)
                        .slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 40),
                    Text(
                      context.tr('أهلًا بيك', 'Welcome'),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineLarge?.copyWith(
                        color: c.onBackground,
                        letterSpacing: -0.02,
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 8),
                    Text(
                      context.tr('سجل دخول وكمل طلبك', 'Sign in and carry on with your order'),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: c.textMuted,
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 32),
                    Form(
                      key: _formKey,
                      child: Column(
                        children: [
                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: c.onBackground,
                            ),
                            decoration: InputDecoration(
                              labelText: context.tr('الإيميل', 'Email'),
                              hintText: 'you@example.com',
                              prefixIcon: Icon(Icons.email_outlined),
                            ),
                            validator: (value) {
                              if (value == null || value.trim().isEmpty) {
                                return context.tr('اكتب الإيميل', 'Enter your email');
                              }
                              if (!RegExp(r'^[\w-\.+]+@([\w-]+\.)+[\w-]{2,}$').hasMatch(value)) {
                                return context.tr('الإيميل ده مش مظبوط', "That email doesn't look right");
                              }
                              return null;
                            },
                          ).animate().fadeIn(duration: 350.ms, delay: 300.ms).slideY(begin: 0.15, end: 0),
                          const SizedBox(height: 16),
                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            textInputAction: TextInputAction.done,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: c.onBackground,
                            ),
                            decoration: InputDecoration(
                              labelText: context.tr('الباسورد', 'Password'),
                              hintText: '••••••••',
                              prefixIcon: const Icon(Icons.lock_outline_rounded),
                              suffixIcon: IconButton(
                                onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                                icon: Icon(
                                  _obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                                ),
                              ),
                            ),
                            validator: (value) {
                              if (value == null || value.isEmpty) {
                                return context.tr('اكتب الباسورد', 'Enter your password');
                              }
                              if (value.length < 6) {
                                return context.tr('الباسورد لازم 6 حروف على الأقل', 'Password needs at least 6 characters');
                              }
                              return null;
                            },
                            onFieldSubmitted: (_) => _handleLogin(),
                          ).animate().fadeIn(duration: 350.ms, delay: 400.ms).slideY(begin: 0.15, end: 0),
                        ],
                      ),
                    ),
                    const SizedBox(height: 4),
                    CheckboxListTile(
                      value: _staySignedIn,
                      onChanged: (value) => setState(() => _staySignedIn = value ?? false),
                      title: Text(
                        context.tr('خليني مسجل', 'Keep me signed in'),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: c.onSurface,
                        ),
                      ),
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      activeColor: c.primary,
                      checkboxShape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 500.ms),
                    const SizedBox(height: 24),
                    SizedBox(
                      height: 52,
                      child: BlocBuilder<AuthCubit, AuthState>(
                        builder: (context, state) {
                          final isLoading = state.status == AuthStatus.loading;
                          final innerC = AppColors.of(context);
                          return FilledButton(
                            onPressed: isLoading ? null : _handleLogin,
                            style: FilledButton.styleFrom(
                              backgroundColor: innerC.primary,
                              foregroundColor: innerC.onPrimary,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                              elevation: 0,
                            ),
                            child: isLoading
                                ? SizedBox(
                                    width: 22,
                                    height: 22,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      valueColor: AlwaysStoppedAnimation<Color>(innerC.onPrimary),
                                    ),
                                  )
                                : Text(
                                    context.tr('دخول', 'Sign in'),
                                    style: theme.textTheme.labelLarge,
                                  ),
                          );
                        },
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 600.ms).slideY(begin: 0.15, end: 0),
                    if (!SupabaseConfig.isConfigured)
                      Padding(
                        padding: const EdgeInsets.only(top: 20),
                        child: Text(
                          'Simulator mode: any email and password work',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.textMuted,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    const Spacer(),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          context.tr('معندكش حساب؟ ', "Don't have an account? "),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.textMuted,
                          ),
                        ),
                        TextButton(
                          onPressed: () => context.push('/register'),
                          child: Text(
                            context.tr('اعمل حساب', 'Sign up'),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: c.primary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ).animate().fadeIn(duration: 350.ms, delay: 700.ms),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
