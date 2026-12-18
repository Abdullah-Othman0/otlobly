import 'dart:math';

import '../../../shared/models/app_models.dart' as app;
import 'chat_models.dart';
import 'supabase_chat_service.dart';
import '../../../core/l10n/lang_cubit.dart';

class ZoResponse {
  final String message;
  final MessageType type;

  /// Server-owned conversation phase: VIEWING_RECOMMENDATION, BUILDING_ORDER,
  /// CONFIRMING_ORDER, ORDER_COMPLETED, IDLE. Empty in simulator mode.
  final String phase;
  final FoodItem? food;
  final OrderSummary? order;
  final String? prompt;

  /// The chat's name from the server, when it has one for this turn.
  final String? title;

  const ZoResponse({
    required this.message,
    this.type = MessageType.text,
    this.phase = '',
    this.food,
    this.order,
    this.prompt,
    this.title,
  });
}

class ChatRepository {
  final SupabaseChatService _service;

  ChatRepository(this._service);

  Future<List<ChatMessage>> getChatHistory() => _service.getChatHistory();

  Future<void> warmup() => _service.warmup();

  /// [action]/[args] are set when the customer tapped a control, so the server
  /// runs it verbatim instead of asking the LLM what they meant. [silent] edits
  /// the order without adding anything to the transcript.
  Future<ZoResponse> askZo(
    String userMessage, {
    String? sessionId,
    String? action,
    Map<String, dynamic>? args,
    bool silent = false,
    bool replay = false,
  }) async {
    try {
      final remote = await _service.recommend(
        userMessage,
        sessionId: sessionId,
        action: action,
        args: args,
        silent: silent,
        replay: replay,
      );
      if (remote != null) {
        return ZoResponse(
          message: remote.message,
          type: remote.type,
          phase: remote.phase,
          food: remote.food,
          order: remote.order,
          prompt: remote.prompt,
          title: remote.title,
        );
      }
    } catch (_) {
      // With a real backend the error must reach the user. The simulator below
      // returns mock food whose ids are not in menu_items, so ordering it fails
      // on a foreign key — silently worse than showing the error.
      if (_service.isLive) rethrow;
    }

    // recommend() also returns null without throwing (no auth session, no
    // session id). Same reasoning: live means never serve mock food.
    if (_service.isLive) {
      throw Exception(tr('لازم تكون مسجل دخول عشان أرد عليك. سجل دخول تاني.', 'You need to be signed in for me to answer. Please sign in again.'));
    }

    // ponytail: offline/dev fallback only — never runs against a live backend
    await _service.saveMessage(role: 'user', content: userMessage, sessionId: sessionId);
    final response = _localSimulator(userMessage);
    await _service.saveMessage(
      role: 'assistant',
      content: response.message,
      type: response.food != null ? 'food_card' : 'text',
      sessionId: sessionId,
      payload: response.food == null
          ? null
          : {
              'food': {
                'id': response.food!.id,
                'name': response.food!.name,
                'description': response.food!.description,
                'image_url': response.food!.imageUrl,
                'price': response.food!.price,
                'category': response.food!.category,
                'tags': response.food!.tags,
              },
            },
    );
    return response;
  }

  Future<void> writeOnboarding({
    required List<String> tags,
    String? avoid,
    String? budget,
    String? style,
  }) =>
      _service.writeOnboarding(tags: tags, avoid: avoid, budget: budget, style: style);

  Future<List<app.Order>> getOrders() => _service.getOrders();

  Future<List<ChatSession>> getSessions() => _service.getSessions();

  Future<String?> pendingOrderSessionId() => _service.pendingOrderSessionId();

  Future<List<ChatMessage>> getSessionMessages(String sessionId) =>
      _service.getSessionMessages(sessionId);

  Future<ChatSession?> createSession(String title) => _service.createSession(title);

  ZoResponse _sim(String message, [FoodItem? food]) => ZoResponse(
        message: message,
        type: food != null ? MessageType.foodCard : MessageType.text,
        phase: food != null ? 'VIEWING_RECOMMENDATION' : 'IDLE',
        food: food,
      );

  ZoResponse _localSimulator(String query) {
    final lower = query.toLowerCase();
    final random = Random();
    final items = _mockItems;

    if (lower.contains('veg') || lower.contains('plant')) {
      final item = items.firstWhere(
        (f) => f.tags.contains('vegetarian'),
        orElse: () => items[random.nextInt(items.length)],
      );
      return _sim('I found a great vegetarian option for you.', item);
    }
    if (lower.contains('spicy') || lower.contains('hot')) {
      final item = items.firstWhere(
        (f) => f.tags.contains('spicy'),
        orElse: () => items[random.nextInt(items.length)],
      );
      return _sim('Here is something with a kick.', item);
    }
    if (lower.contains('burger') || lower.contains('beef')) {
      final item = items.firstWhere(
        (f) => f.tags.contains('beef'),
        orElse: () => items[random.nextInt(items.length)],
      );
      return _sim('This burger should hit the spot.', item);
    }
    if (lower.contains('no') || lower.contains('else') || lower.contains('another')) {
      return _sim('Tell me more about what you are craving.');
    }
    final item = items[random.nextInt(items.length)];
    return _sim('I picked this based on what is popular right now.', item);
  }

  List<FoodItem> get _mockItems => const [
        FoodItem(
          id: '1',
          name: 'Roasted Cauliflower Steak',
          description: 'Charred cauliflower with tahini drizzle.',
          imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
          price: 18,
          category: 'Mains',
          tags: ['vegetarian', 'vegan', 'healthy'],
        ),
        FoodItem(
          id: '2',
          name: 'Sichuan Mapo Tofu',
          description: 'Silken tofu in chili bean sauce.',
          imageUrl: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=400',
          price: 19,
          category: 'Mains',
          tags: ['spicy', 'sichuan', 'bold'],
        ),
        FoodItem(
          id: '3',
          name: 'Wagyu Burger',
          description: 'A5 wagyu patty, truffle aioli.',
          imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400',
          price: 28,
          category: 'Mains',
          tags: ['beef', 'premium', 'burger'],
        ),
      ];
}
