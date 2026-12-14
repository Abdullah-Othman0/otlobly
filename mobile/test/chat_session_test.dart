import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/chat/cubit/chat_cubit.dart';
import 'package:mobile/features/chat/data/chat_models.dart';
import 'package:mobile/features/chat/data/chat_repository.dart';
import 'package:mobile/features/chat/data/supabase_chat_service.dart';

class FakeChatRepository extends ChatRepository {
  FakeChatRepository() : super(const SupabaseChatService(null));

  List<ChatSession> sessions = [];
  String? pendingSession;
  bool pendingFails = false;
  final Set<String> missingSessions = {};
  final List<String?> askedWith = [];
  int created = 0;

  @override
  Future<void> warmup() async {}

  @override
  Future<List<ChatSession>> getSessions() async => sessions;

  @override
  Future<String?> pendingOrderSessionId() async {
    if (pendingFails) throw Exception('network');
    return pendingSession;
  }

  @override
  Future<List<ChatMessage>> getSessionMessages(String sessionId) async =>
      const [];

  @override
  Future<List<ChatMessage>> getChatHistory() async => const [];

  @override
  Future<ChatSession?> createSession(String title) async {
    created++;
    return ChatSession(id: 'new-$created', title: title, messages: const []);
  }

  @override
  Future<ZoResponse> askZo(
    String userMessage, {
    String? sessionId,
    String? action,
    Map<String, dynamic>? args,
    bool silent = false,
    bool replay = false,
  }) async {
    askedWith.add(sessionId);
    if (missingSessions.contains(sessionId)) throw const ChatSessionNotFound();
    return const ZoResponse(message: 'تمام');
  }
}

const _old = ChatSession(id: 'old-account-session', title: 'old', messages: []);

void main() {
  test('reset forgets the previous account\'s session', () async {
    final repo =
        FakeChatRepository()
          ..sessions = [_old]
          ..pendingSession = _old.id;
    final cubit = ChatCubit(repo);
    await cubit.loadChat();
    expect(cubit.state.activeSession?.id, _old.id);

    cubit.reset();
    expect(cubit.state.activeSession, isNull);
    expect(cubit.state.messages, isEmpty);
    await cubit.close();
  });

  test(
    'loadChat for an account with no sessions drops the old active session',
    () async {
      final repo =
          FakeChatRepository()
            ..sessions = [_old]
            ..pendingSession = _old.id;
      final cubit = ChatCubit(repo);
      await cubit.loadChat();

      repo.sessions = [];
      repo.pendingSession = null; // a new account signed in
      await cubit.loadChat();
      expect(cubit.state.activeSession, isNull);

      await cubit.sendMessage('عايز كشري');
      expect(repo.askedWith.single, 'new-1');
      await cubit.close();
    },
  );

  test(
    'a 404 for the session opens a new one and sends the turn once more',
    () async {
      final repo =
          FakeChatRepository()
            ..sessions = [_old]
            ..pendingSession = _old.id
            ..missingSessions.add(_old.id);
      final cubit = ChatCubit(repo);
      await cubit.loadChat();

      await cubit.sendMessage('عايز كشري');
      expect(repo.askedWith, [_old.id, 'new-1']);
      expect(cubit.state.activeSession?.id, 'new-1');
      expect(cubit.state.errorMessage, isNull);
      expect(cubit.state.messages.last.content, 'تمام');
      await cubit.close();
    },
  );

  test('retries only once when the new session is also missing', () async {
    final repo =
        FakeChatRepository()
          ..sessions = [_old]
          ..pendingSession = _old.id
          ..missingSessions.addAll([_old.id, 'new-1']);
    final cubit = ChatCubit(repo);
    await cubit.loadChat();

    await cubit.sendMessage('عايز كشري');
    expect(repo.created, 1);
    expect(repo.askedWith, [_old.id, 'new-1']);
    expect(cubit.state.errorMessage, isNotNull);
    expect(cubit.state.isLoading, isFalse);
    await cubit.close();
  });

  group('opening the app', () {
    const other = ChatSession(id: 'other', title: 'other', messages: []);

    test('starts a fresh chat when no order is on its way', () async {
      final repo = FakeChatRepository()..sessions = [_old, other];
      final cubit = ChatCubit(repo);
      await cubit.loadChat();

      expect(cubit.state.activeSession, isNull);
      expect(cubit.state.messages, isEmpty);
      expect(cubit.state.sessions.map((s) => s.id), [_old.id, other.id]);

      await cubit.sendMessage('عايز كشري');
      expect(repo.askedWith.single, 'new-1');
      await cubit.close();
    });

    test('opens the chat of an order that is on its way', () async {
      final repo =
          FakeChatRepository()
            ..sessions = [_old, other]
            ..pendingSession = other.id;
      final cubit = ChatCubit(repo);
      await cubit.loadChat();

      expect(cubit.state.activeSession?.id, other.id);
      expect(cubit.state.sessions.map((s) => s.id), [_old.id]);
      await cubit.close();
    });

    test('starts fresh when the order lookup fails', () async {
      final repo =
          FakeChatRepository()
            ..sessions = [_old]
            ..pendingFails = true;
      final cubit = ChatCubit(repo);
      await cubit.loadChat();

      expect(cubit.state.activeSession, isNull);
      expect(cubit.state.errorMessage, isNull);
      await cubit.close();
    });
  });
}
