import 'package:shared_preferences/shared_preferences.dart';
import 'package:get_it/get_it.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../constants/supabase_config.dart';
import '../location/location_service.dart';

import '../../features/auth/cubit/auth_cubit.dart';
import '../../features/auth/data/auth_repository.dart';

import '../../features/chat/cubit/chat_cubit.dart';
import '../../features/chat/data/chat_repository.dart';
import '../../features/chat/data/supabase_chat_service.dart';

import '../../features/settings/cubit/theme_cubit.dart';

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
      // Singleton on purpose: it caches the fix and latches a refusal, both of
      // which are pointless if every request builds a new one.
      chatService = SupabaseChatService(client, location: LocationService());
    } else {
      // No backend, no ranking, nothing to locate for.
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
  }
}
