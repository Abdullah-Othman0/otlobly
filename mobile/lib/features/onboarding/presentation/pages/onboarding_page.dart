import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/di/injection.dart';
import '../../../../core/theme/app_colors.dart';

class OnboardingPage extends StatefulWidget {
  const OnboardingPage({super.key});

  static const seenKey = 'intro_seen';

  @override
  State<OnboardingPage> createState() => _OnboardingPageState();
}

class _OnboardingPageState extends State<OnboardingPage> {
  final PageController _pageController = PageController();
  int _currentPage = 0;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  void _nextPage() {
    if (_currentPage < 2) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOutCubic,
      );
    } else {
      _done();
    }
  }

  // First launch only: once seen (finished or skipped), splash goes to login.
  Future<void> _done() async {
    await sl<SharedPreferences>().setBool(OnboardingPage.seenKey, true);
    if (mounted) context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    final slides = [
      _SlideData(
        title: 'Meet Otlobly',
        description: 'Otlobly\'s AI concierge learns what you love and finds the perfect food every time.',
        icon: Icons.smart_toy_rounded,
        illustrationColor: c.primary,
      ),
      _SlideData(
        title: 'Chat to Order',
        description: 'Just say what you\'re craving. Otlobly suggests, you approve, and the order is placed.',
        icon: Icons.chat_bubble_outline_rounded,
        illustrationColor: c.secondary,
      ),
      _SlideData(
        title: 'Fast & Personal',
        description: 'No endless menus. Otlobly uses your taste and dietary needs to decide in seconds.',
        icon: Icons.favorite_outline_rounded,
        illustrationColor: c.tertiary,
      ),
    ];

    return Scaffold(
      backgroundColor: c.background,
      body: SafeArea(
        child: Column(
          children: [
            Align(
              alignment: Alignment.topRight,
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: TextButton(
                  onPressed: _done,
                  child: Text(
                    'Skip',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: c.onSurfaceVariant,
                    ),
                  ),
                ),
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _pageController,
                itemCount: slides.length,
                onPageChanged: (index) => setState(() => _currentPage = index),
                itemBuilder: (context, index) {
                  final slide = slides[index];
                  return _OnboardingSlideWidget(
                    slide: slide,
                    isActive: index == _currentPage,
                  ).animate(delay: Duration(milliseconds: index * 100)).fadeIn(duration: 350.ms).slideY(begin: 0.08, end: 0);
                },
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(slides.length, (index) {
                return AnimatedContainer(
                  duration: const Duration(milliseconds: 350),
                  margin: const EdgeInsets.symmetric(horizontal: 4),
                  width: _currentPage == index ? 20 : 6,
                  height: 6,
                  decoration: BoxDecoration(
                    color: _currentPage == index ? c.primary : c.outlineVariant,
                    borderRadius: BorderRadius.circular(3),
                  ),
                );
              }),
            ),
            const SizedBox(height: 40),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
              child: SizedBox(
                width: double.infinity,
                height: 52,
                child: FilledButton(
                  onPressed: _nextPage,
                  style: FilledButton.styleFrom(
                    backgroundColor: c.primary,
                    foregroundColor: c.onPrimary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    elevation: 0,
                  ),
                  child: Text(
                    _currentPage == slides.length - 1 ? 'Get Started' : 'Next',
                    style: theme.textTheme.labelLarge,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SlideData {
  final String title;
  final String description;
  final IconData icon;
  final Color illustrationColor;

  _SlideData({
    required this.title,
    required this.description,
    required this.icon,
    required this.illustrationColor,
  });
}

class _OnboardingSlideWidget extends StatelessWidget {
  final _SlideData slide;
  final bool isActive;

  const _OnboardingSlideWidget({
    required this.slide,
    required this.isActive,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 40),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 120,
            height: 120,
            decoration: BoxDecoration(
              color: slide.illustrationColor.withValues(alpha: 0.06),
              shape: BoxShape.circle,
            ),
            child: Center(
              child: Icon(
                slide.icon,
                size: 48,
                color: slide.illustrationColor,
              ),
            ),
          ).animate(target: isActive ? 1 : 0).scale(duration: 400.ms, curve: Curves.easeOutBack),
          const SizedBox(height: 56),
          Text(
            slide.title,
            style: theme.textTheme.displaySmall?.copyWith(
              fontWeight: FontWeight.w500,
              color: c.onBackground,
              letterSpacing: -0.02,
            ),
            textAlign: TextAlign.center,
          ).animate(target: isActive ? 1 : 0).fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.15, end: 0),
          const SizedBox(height: 20),
          Text(
            slide.description,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: c.onSurfaceVariant,
              height: 1.7,
            ),
            textAlign: TextAlign.center,
          ).animate(target: isActive ? 1 : 0).fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.15, end: 0),
        ],
      ),
    );
  }
}
