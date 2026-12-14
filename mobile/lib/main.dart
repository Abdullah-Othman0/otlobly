import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/di/injection.dart';
import 'core/router/app_router.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/cubit/auth_cubit.dart';
import 'features/chat/cubit/chat_cubit.dart';
import 'features/settings/cubit/theme_cubit.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Injection.init();
  runApp(const App());
}

class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (context) => sl<AuthCubit>()),
        BlocProvider(create: (context) => sl<ChatCubit>()),
        BlocProvider(create: (context) => sl<ThemeCubit>()),
      ],
      // The chat cubit lives as long as the app. Without this, signing out and
      // into another account kept the old account's session id, and every
      // message to it came back 404.
      child: BlocListener<AuthCubit, AuthState>(
        listenWhen: (prev, next) =>
            prev.status != next.status && next.status == AuthStatus.unauthenticated,
        listener: (context, _) => context.read<ChatCubit>().reset(),
        child: BlocBuilder<ThemeCubit, ThemeState>(
          builder: (context, state) {
            return MaterialApp.router(
              title: 'Otlobly',
              theme: AppTheme.light,
              darkTheme: AppTheme.dark,
              themeMode: state.mode,
              debugShowCheckedModeBanner: false,
              // The app talks Egyptian Arabic, so the whole UI runs right-to-left.
              locale: const Locale('ar', 'EG'),
              supportedLocales: const [Locale('ar', 'EG'), Locale('en')],
              localizationsDelegates: GlobalMaterialLocalizations.delegates,
              routerConfig: appRouter,
            );
          },
        ),
      ),
    );
  }
}
