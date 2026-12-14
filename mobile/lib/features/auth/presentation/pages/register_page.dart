import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/constants/supabase_config.dart';
import '../../../../core/theme/app_colors.dart';
import '../../cubit/auth_cubit.dart';
import '../widgets/auth_header.dart';
import '../../../../core/l10n/lang_cubit.dart';

class RegisterPage extends StatefulWidget {
  const RegisterPage({super.key});

  @override
  State<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends State<RegisterPage> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _agreeToTerms = false;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleRegister() async {
    if (!_formKey.currentState!.validate()) return;
    if (!_agreeToTerms) {
      final c = AppColors.of(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(context.tr('لازم توافق على الشروط والأحكام الأول', 'Please accept the terms and conditions first')),
          behavior: SnackBarBehavior.floating,
          backgroundColor: c.error,
        ),
      );
      return;
    }

    await context.read<AuthCubit>().signUp(
          _emailController.text.trim(),
          _passwordController.text,
          fullName: _nameController.text.trim(),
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
                listener: (context, state) {
                  if (state.status == AuthStatus.authenticated) {
                    context.go('/taste-onboarding');
                  } else if (state.status == AuthStatus.error) {
                    final lc = AppColors.of(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(state.errorMessage ?? context.tr('معرفناش نعمل الحساب، جرب تاني', "We couldn't create the account. Try again.")),
                        behavior: SnackBarBehavior.floating,
                        backgroundColor: lc.error,
                      ),
                    );
                  }
                },
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SizedBox(height: 16),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: IconButton(
                        onPressed: () => context.pop(),
                        icon: Icon(
                          Icons.arrow_back_ios_new_rounded,
                          color: c.onSurface,
                          size: 18,
                        ),
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(),
                      ),
                    ).animate().fadeIn(duration: 300.ms).slideX(begin: -0.15, end: 0),
                    const SizedBox(height: 12),
                    const AuthHeader()
                        .animate()
                        .fadeIn(duration: 350.ms, delay: 100.ms)
                        .slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 32),
                    Text(
                      context.tr('اعمل حساب', 'Create an account'),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineLarge?.copyWith(
                        color: c.onBackground,
                        letterSpacing: -0.02,
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 8),
                    Text(
                      context.tr('سجل وقول عايز تاكل إيه، وإحنا نوصلهولك', "Sign up, tell us what you want to eat, and we'll deliver it"),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: c.textMuted,
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 300.ms).slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 32),
                    Form(
                      key: _formKey,
                      child: Column(
                        children: [
                          TextFormField(
                            controller: _nameController,
                            textInputAction: TextInputAction.next,
                            textCapitalization: TextCapitalization.words,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: c.onBackground,
                            ),
                            decoration: InputDecoration(
                              labelText: context.tr('الاسم', 'Name'),
                              hintText: context.tr('أحمد محمد', 'Ahmed Mohamed'),
                              prefixIcon: Icon(Icons.person_outline_rounded),
                            ),
                            validator: (value) {
                              if (value == null || value.trim().isEmpty) {
                                return context.tr('اكتب اسمك', 'Enter your name');
                              }
                              return null;
                            },
                          ).animate().fadeIn(duration: 350.ms, delay: 400.ms).slideY(begin: 0.15, end: 0),
                          const SizedBox(height: 16),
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
                          ).animate().fadeIn(duration: 350.ms, delay: 500.ms).slideY(begin: 0.15, end: 0),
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
                                return context.tr('اكتب باسورد', 'Enter a password');
                              }
                              if (value.length < 6) {
                                return context.tr('الباسورد لازم 6 حروف على الأقل', 'Password needs at least 6 characters');
                              }
                              return null;
                            },
                            onFieldSubmitted: (_) => _handleRegister(),
                          ).animate().fadeIn(duration: 350.ms, delay: 600.ms).slideY(begin: 0.15, end: 0),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Checkbox(
                          value: _agreeToTerms,
                          onChanged: (value) => setState(() => _agreeToTerms = value ?? false),
                          activeColor: c.primary,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: RichText(
                              text: TextSpan(
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: c.textMuted,
                                  height: 1.5,
                                ),
                                children: [
                                  TextSpan(text: context.tr('موافق على ', 'I agree to the ')),
                                  TextSpan(
                                    text: context.tr('الشروط والأحكام', 'terms and conditions'),
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: c.primary,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ).animate().fadeIn(duration: 350.ms, delay: 700.ms),
                    const SizedBox(height: 24),
                    SizedBox(
                      height: 52,
                      child: BlocBuilder<AuthCubit, AuthState>(
                        builder: (context, state) {
                          final isLoading = state.status == AuthStatus.loading;
                          final innerC = AppColors.of(context);
                          return FilledButton(
                            onPressed: isLoading ? null : _handleRegister,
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
                                    context.tr('اعمل الحساب', 'Create account'),
                                    style: theme.textTheme.labelLarge,
                                  ),
                          );
                        },
                      ),
                    ).animate().fadeIn(duration: 350.ms, delay: 800.ms).slideY(begin: 0.15, end: 0),
                    if (!SupabaseConfig.isConfigured)
                      Padding(
                        padding: const EdgeInsets.only(top: 20),
                        child: Text(
                          'Simulator mode: any details work',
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
                          context.tr('عندك حساب؟ ', 'Have an account? '),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.textMuted,
                          ),
                        ),
                        TextButton(
                          onPressed: () => context.pop(),
                          child: Text(
                            context.tr('سجل دخول', 'Sign in'),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: c.primary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ).animate().fadeIn(duration: 350.ms, delay: 900.ms),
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
