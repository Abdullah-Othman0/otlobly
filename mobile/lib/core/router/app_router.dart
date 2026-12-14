import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/presentation/pages/login_page.dart';
import '../../features/auth/presentation/pages/register_page.dart';
import '../../features/onboarding/presentation/pages/onboarding_page.dart';
import '../../features/onboarding/presentation/pages/taste_onboarding_page.dart';
import '../../features/splash/presentation/pages/splash_page.dart';
import '../../features/chat/presentation/pages/chat_page.dart';
import '../../features/delivery/delivery_details_page.dart';
import '../../features/orders/presentation/pages/order_history_page.dart';
import '../../features/profile/presentation/pages/profile_page.dart';
import '../../features/notifications/presentation/pages/notifications_page.dart';
import '../../features/help/presentation/pages/help_center_page.dart';
import '../../features/help/presentation/pages/contact_support_page.dart';
import '../../features/legal/presentation/pages/terms_page.dart';
import '../../features/error/presentation/pages/no_internet_page.dart';
import '../../features/error/presentation/pages/error_page.dart';
import '../../features/error/presentation/pages/loading_page.dart';
import '../../core/l10n/lang_cubit.dart';

final GlobalKey<NavigatorState> rootNavigatorKey = GlobalKey<NavigatorState>();

final GoRouter appRouter = GoRouter(
  navigatorKey: rootNavigatorKey,
  initialLocation: '/splash',
  routes: [
    GoRoute(
      path: '/delivery-details',
      name: 'delivery-details',
      builder: (context, state) => DeliveryDetailsPage(
        pinOnly: state.uri.queryParameters['pinOnly'] == '1',
      ),
    ),
    GoRoute(
      path: '/splash',
      name: 'splash',
      builder: (context, state) => const SplashPage(),
    ),
    GoRoute(
      path: '/onboarding',
      name: 'onboarding',
      builder: (context, state) => const OnboardingPage(),
    ),
    GoRoute(
      path: '/taste-onboarding',
      name: 'taste-onboarding',
      builder: (context, state) => const TasteOnboardingPage(),
    ),
    GoRoute(
      path: '/login',
      name: 'login',
      builder: (context, state) => const LoginPage(),
    ),
    GoRoute(
      path: '/register',
      name: 'register',
      builder: (context, state) => const RegisterPage(),
    ),
    GoRoute(
      path: '/chat',
      name: 'chat',
      builder: (context, state) => const ChatPage(),
    ),
    GoRoute(
      path: '/orders',
      name: 'orders',
      builder: (context, state) => const OrderHistoryPage(),
    ),
    GoRoute(
      path: '/profile',
      name: 'profile',
      builder: (context, state) => const ProfilePage(),
    ),
    GoRoute(
      path: '/notifications',
      name: 'notifications',
      builder: (context, state) => const NotificationsPage(),
    ),
    GoRoute(
      path: '/help',
      name: 'help',
      builder: (context, state) => const HelpCenterPage(),
    ),
    GoRoute(
      path: '/contact-support',
      name: 'contact-support',
      builder: (context, state) => const ContactSupportPage(),
    ),
    GoRoute(
      path: '/terms',
      name: 'terms',
      builder: (context, state) => const TermsPage(),
    ),
    GoRoute(
      path: '/no-internet',
      name: 'no-internet',
      builder: (context, state) => const NoInternetPage(),
    ),
    GoRoute(
      path: '/error',
      name: 'error',
      builder: (context, state) => ErrorPage(
        message: state.uri.queryParameters['message'] ?? tr('حصلت مشكلة', 'Something went wrong'),
      ),
    ),
    GoRoute(
      path: '/loading',
      name: 'loading',
      builder: (context, state) => LoadingPage(
        message: state.uri.queryParameters['message'] ?? tr('ثانية واحدة…', 'Loading…'),
      ),
    ),
  ],
  errorBuilder: (context, state) => ErrorPage(
    message: tr('الصفحة دي مش موجودة', 'Page not found'),
  ),
);
