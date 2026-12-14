import 'package:shared_preferences/shared_preferences.dart';
import 'package:get_it/get_it.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../constants/supabase_config.dart';

import '../../features/auth/cubit/auth_cubit.dart';
import '../../features/auth/data/auth_repository.dart';

import '../../features/chat/cubit/chat_cubit.dart';
import '../../features/chat/data/chat_repository.dart';
import '../../features/chat/data/supabase_chat_service.dart';

import '../../features/settings/cubit/theme_cubit.dart';
import '../l10n/lang_cubit.dart';

final GetIt sl = GetIt.instance;

class Injection {
  static Future<void> init() async {
    final SharedPreferences sharedPreferences =
        await SharedPreferences.getInstance();
    sl.registerLazySingleton<SharedPreferences>(() => sharedPreferences);

    // Supabase initialization
    GoTrueClient? authClient;
    SupabaseChatService chatService;
    if (SupabaseConfig.isConfigured) {
      await Supabase.initialize(
        url: SupabaseConfig.url,
        publishableKey: SupabaseConfig.publishableKey,
      );
      final client = Supabase.instance.client;
      authClient = client.auth;
      chatService = SupabaseChatService(client);
    } else {
      chatService = const SupabaseChatService(null);
    }

    // Auth
    sl.registerLazySingleton<AuthRepository>(
      () => AuthRepository(
        authClient,
        SupabaseConfig.isConfigured ? Supabase.instance.client : null,
      ),
    );
    sl.registerFactory<AuthCubit>(
      () => AuthCubit(sl<AuthRepository>(), sl<SharedPreferences>()),
    );

    // Chat
    sl.registerLazySingleton<SupabaseChatService>(() => chatService);
    sl.registerLazySingleton<ChatRepository>(
      () => ChatRepository(sl<SupabaseChatService>()),
    );
    sl.registerFactory<ChatCubit>(() => ChatCubit(sl<ChatRepository>()));

    // Theme
    sl.registerFactory<ThemeCubit>(() => ThemeCubit(sl<SharedPreferences>()));

    // Language: read before the first screen, so cubits and repositories
    // created before the app builds already speak it.
    sl.registerLazySingleton<LangCubit>(() => LangCubit(sl<SharedPreferences>()));
    sl<LangCubit>();
  }
}
