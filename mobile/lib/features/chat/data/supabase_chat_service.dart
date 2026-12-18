import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';

import '../../../core/constants/api_config.dart';
import '../../../core/constants/supabase_config.dart';
import '../../../shared/models/app_models.dart' as app;
import 'chat_models.dart';
import '../../../core/l10n/lang_cubit.dart';

/// The server has no chat session with this id for the signed-in user, e.g.
/// it belonged to the account that was signed in before.
class ChatSessionNotFound implements Exception {
  const ChatSessionNotFound();

  @override
  String toString() => tr('المحادثة دي مش موجودة. ابدأ محادثة جديدة.', "This chat doesn't exist any more. Start a new chat.");
}

bool _isSessionNotFound(String body) {
  try {
    final decoded = jsonDecode(body);
    return decoded is Map && decoded['message'] == 'session not found';
  } catch (_) {
    return false;
  }
}

class SupabaseChatService {
  final SupabaseClient? client;
  final Uuid uuid;

  const SupabaseChatService(this.client, {this.uuid = const Uuid()});

  bool get _isLive => SupabaseConfig.isConfigured && client != null;

  /// True when a real backend is reachable, so failures must surface instead of
  /// being replaced by the offline simulator's mock food.
  bool get isLive => _isLive;

  /// Wakes the Render free instance (~30s cold start) while the user is still
  /// reading the chat, so the first real message doesn't pay for it.
  /// Fire and forget — a failed warmup changes nothing.
  Future<void> warmup() async {
    if (!_isLive) return;
    try {
      await http.get(ApiConfig.health).timeout(const Duration(seconds: 60));
    } catch (_) {
      // best effort
    }
  }

  Future<List<ChatMessage>> getChatHistory() async {
    if (!_isLive) return _welcomeMessages();
    final c = client;
    if (c == null) return _welcomeMessages();

    final userId = c.auth.currentUser?.id;
    if (userId == null) return _welcomeMessages();

    final rows = await c
        .from('chat_messages')
        .select()
        .eq('user_id', userId)
        // postgrest-dart defaults to DESCENDING; a chat reads oldest first.
        .order('created_at', ascending: true);

    if ((rows as List).isEmpty) return _welcomeMessages();
    return rows.map((r) => _messageFromRow(r)).toList();
  }

  /// One turn of the agent: the server decides the action, runs it, and
  /// returns the resulting card plus the conversation phase it left behind.
  Future<ZoRemoteResult?> recommend(
    String query, {
    String? sessionId,
    String? action,
    Map<String, dynamic>? args,
    bool silent = false,
    bool replay = false,
  }) async {
    if (!_isLive) return null;
    final c = client;
    if (c == null) return null;
    final session = c.auth.currentSession;
    if (session == null) return null;
    if (sessionId == null) return null;

    final uri = Uri.parse('${ApiConfig.chatSessionMessages}/$sessionId/messages');
    final http.Response res;
    try {
      // 60s: worst case is a ~35s Render cold start plus the server's 12s LLM
      // timeout. A shorter cap turns a normal cold start into a failed message.
      res = await http.post(
        uri,
        headers: {
          'Authorization': 'Bearer ${session.accessToken}',
          'Content-Type': 'application/json',
        },
        body: jsonEncode({
          'content': query,
          if (action != null) 'action': action,
          if (args != null) 'args': args,
          if (silent) 'silent': true,
          // A retry of a turn the server already logged: don't log it twice.
          if (replay) 'replay': true,
          // The language the bot answers in and names dishes in.
          'lang': currentLang.name,
        }),
      ).timeout(const Duration(seconds: 60));
    } on TimeoutException {
      throw Exception(tr('النت بطيء أو السيرفر لسه بيصحى. جرب تاني كمان شوية.', 'The connection is slow or the server is still waking up. Try again in a bit.'));
    }

    if (res.statusCode == 401) {
      throw Exception(tr('الجلسة خلصت. سجل دخول تاني.', 'Your session expired. Please sign in again.'));
    }
    if (res.statusCode == 404 && _isSessionNotFound(res.body)) {
      throw const ChatSessionNotFound();
    }
    // Any 2xx: NestJS answers POST with 201 by default, not 200.
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception(tr('حصلت مشكلة ومقدرتش أرد دلوقتي (${res.statusCode}). جرب تاني.', "Something went wrong and I couldn't answer (${res.statusCode}). Try again."));
    }
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (body['error'] != null) throw Exception(body['error'].toString());
    // server wraps responses in { data, success, timestamp }
    final data = (body['data'] is Map ? body['data'] : body) as Map<String, dynamic>;

    FoodItem? food;
    final f = data['food'];
    if (f is Map) {
      food = _foodItemFromPayload(Map<String, dynamic>.from(f));
    }

    OrderSummary? order;
    final o = data['order'];
    if (o is Map) {
      order = _orderSummaryFromPayload(Map<String, dynamic>.from(o));
    }

    return ZoRemoteResult(
      message: data['message'] as String? ?? tr('جرب ده، ممكن يعجبك.', 'Try this one, you might like it.'),
      // The agent decides what this turn is: a dish, an order draft, or talk.
      type: _parseType(data['type'] as String? ?? (food != null ? 'food_card' : 'text')),
      phase: data['state'] as String? ?? '',
      food: food,
      order: order,
      // messages already persisted by the server
      alreadySaved: true,
      prompt: data['prompt'] as String?,
      title: data['title'] as String?,
    );
  }

  Future<void> writeOnboarding({
    required List<String> tags,
    String? avoid,
    String? budget,
    String? style,
  }) async {
    if (!_isLive) return;
    final c = client;
    if (c == null) return;

    for (final t in tags) {
      await c.rpc('upsert_taste_tag', params: {
        'p_tag': t,
        'p_weight': 2,
        'p_parent': null,
      });
    }
    if (avoid != null && avoid.trim().isNotEmpty) {
      await c.rpc('write_memory', params: {
        'p_type': 'avoid',
        'p_value': avoid.trim(),
        'p_source': 'onboarding',
        'p_expires_at': null,
      });
    }
    if (budget != null && budget.trim().isNotEmpty) {
      await c.rpc('write_memory', params: {
        'p_type': 'budget',
        'p_value': budget.trim(),
        'p_source': 'onboarding',
        'p_expires_at': null,
      });
    }
    if (style != null && style.trim().isNotEmpty) {
      await c.rpc('upsert_taste_tag', params: {
        'p_tag': style.trim(),
        'p_weight': 1.5,
        'p_parent': null,
      });
    }
  }

  Future<void> saveMessage({
    required String role,
    required String content,
    String type = 'text',
    Map<String, dynamic>? payload,
    String? sessionId,
  }) async {
    if (!_isLive) return;
    final c = client;
    if (c == null) return;

    final userId = c.auth.currentUser?.id;
    if (userId == null) return;

    await c.from('chat_messages').insert({
      'user_id': userId,
      'role': role,
      'content': content,
      'type': type,
      if (payload != null) 'payload': payload,
      if (sessionId != null) 'session_id': sessionId,
    });
  }

  Future<List<ChatSession>> getSessions() async {
    if (!_isLive) return [];
    final c = client;
    if (c == null) return [];

    final userId = c.auth.currentUser?.id;
    if (userId == null) return [];

    final rows = await c
        .from('chat_sessions')
        .select()
        .eq('user_id', userId)
        .order('created_at', ascending: false);

    return (rows as List)
        .map(
          (r) => ChatSession(
            id: r['id'].toString(),
            title: r['title'] as String,
            messages: const [],
          ),
        )
        .toList();
  }

  /// The chat where the customer's newest order that is still on its way was
  /// placed, or null. Orders older than [pendingFor] don't count: an order
  /// nobody moved past "placed" for half a day isn't one they're waiting on.
  Future<String?> pendingOrderSessionId({
    Duration pendingFor = const Duration(hours: 12),
  }) async {
    if (!_isLive) return null;
    final c = client;
    if (c == null) return null;

    final userId = c.auth.currentUser?.id;
    if (userId == null) return null;

    final since = DateTime.now().toUtc().subtract(pendingFor).toIso8601String();
    final orders = await c
        .from('orders')
        .select('id')
        .eq('user_id', userId)
        .inFilter('status', ['placed', 'confirmed', 'out_for_delivery'])
        .gte('created_at', since)
        .order('created_at', ascending: false)
        .limit(1);
    if ((orders as List).isEmpty) return null;

    final rows = await c
        .from('chat_messages')
        .select('session_id')
        .eq('user_id', userId)
        .eq('type', 'order_confirmation')
        .eq('payload->order->>order_id', orders.first['id'].toString())
        .not('session_id', 'is', null)
        .limit(1);
    if ((rows as List).isEmpty) return null;
    return rows.first['session_id']?.toString();
  }

  Future<List<ChatMessage>> getSessionMessages(String sessionId) async {
    if (!_isLive) return const [];
    final c = client;
    if (c == null) return const [];

    final rows = await c
        .from('chat_messages')
        .select()
        .eq('session_id', sessionId)
        // postgrest-dart defaults to DESCENDING; a chat reads oldest first.
        .order('created_at', ascending: true);

    return (rows as List).map((r) => _messageFromRow(r)).toList();
  }

  Future<ChatSession?> createSession(String title) async {
    if (!_isLive) return null;
    final c = client;
    if (c == null) return null;

    final userId = c.auth.currentUser?.id;
    if (userId == null) return null;

    final row = await c
        .from('chat_sessions')
        .insert({'user_id': userId, 'title': title})
        .select()
        .single();

    return ChatSession(
      id: row['id'].toString(),
      title: row['title'] as String,
      messages: const [],
    );
  }

  Future<List<app.Order>> getOrders() async {
    if (!_isLive) return [];
    final c = client;
    if (c == null) return [];

    final userId = c.auth.currentUser?.id;
    if (userId == null) return [];

    final rows = await c
        .from('orders')
        .select('*, order_items(*, menu_items(name, name_ar)), restaurants(name, name_ar)')
        .eq('user_id', userId)
        .order('created_at', ascending: false);

    return (rows as List).map((r) {
      final createdAt = DateTime.parse(r['created_at'] as String).toLocal();
      final restaurant = r['restaurants'] is Map ? r['restaurants'] as Map : null;
      final restaurantName = restaurant == null
          ? tr('اطلبلي', 'Otlobly')
          : localName(restaurant['name'] as String?, restaurant['name_ar'] as String?);
      return app.Order(
        id: r['id'].toString(),
        orderId: (r['id'] as String).substring(0, 8).toUpperCase(),
        restaurantId: r['restaurant_id']?.toString() ?? '',
        restaurantName: restaurantName,
        // No restaurant photos yet; the card falls back to an icon. A stock
        // sushi photo on a koshary order was worse than nothing.
        restaurantImageUrl: '',
        items: (r['order_items'] as List)
            .map(
              (i) => app.OrderItem(
                foodItem: app.FoodItem(
                  id: i['menu_item_id']?.toString() ?? '',
                  // The name saved with the order, unless the dish is still on
                  // the menu with a name in the language in use.
                  name: i['menu_items'] is Map
                      ? localName(
                          (i['menu_items'] as Map)['name'] as String? ?? i['name'] as String,
                          (i['menu_items'] as Map)['name_ar'] as String? ?? i['name'] as String,
                        )
                      : i['name'] as String,
                  description: '',
                  imageUrl: '',
                  price: (i['price_at_order'] as num? ?? i['unit_price'] as num? ?? 0)
                      .toDouble(),
                  category: 'Mains',
                  tags: const [],
                  isAvailable: true,
                ),
                quantity: (i['qty'] as int?) ?? (i['quantity'] as int? ?? 1),
              ),
            )
            .toList(),
        subtotal: (r['subtotal'] as num?)?.toDouble() ?? 0,
        tax: (r['tax'] as num?)?.toDouble() ?? 0,
        deliveryFee: (r['delivery_fee'] as num?)?.toDouble() ?? 0,
        total: (r['total'] as num?)?.toDouble() ?? 0,
        status: r['status'] as String,
        createdAt: createdAt,
        estimatedDelivery: r['estimated_delivery'] != null
            ? DateTime.parse(r['estimated_delivery'] as String).toLocal()
            : createdAt,
        deliveryAddress: r['address_line'] as String? ?? '',
        paymentMethod: 'Cash',
      );
    }).toList();
  }

  List<ChatMessage> _welcomeMessages() => [
        ChatMessage(
          id: uuid.v4(),
          content: tr(
            'أهلا! قولي نفسك في إيه وأنا أدورلك على أحسن حاجة قريبة منك.',
            "Hi! Tell me what you're craving and I'll find the best thing near you.",
          ),
          sender: MessageSender.assistant,
          type: MessageType.text,
          timestamp: DateTime.now().subtract(const Duration(minutes: 1)),
        ),
        ChatMessage(
          id: uuid.v4(),
          content: tr(
            'جرب: "عايز حاجة حراقة" أو "برجر بأقل من 200" أو "عايز كشري".',
            'Try: "something spicy", "a burger under 200" or "koshary".',
          ),
          sender: MessageSender.assistant,
          type: MessageType.text,
          timestamp: DateTime.now(),
        ),
      ];

  ChatMessage _messageFromRow(Map<String, dynamic> row) {
    return ChatMessage(
      id: row['id'].toString(),
      content: row['content'] as String,
      sender: _parseSender(row['role'] as String),
      type: _parseType(row['type'] as String? ?? 'text'),
      // Postgres sends UTC; without toLocal() history shows 02:31 for a
      // message sent at 04:31 Cairo time.
      timestamp: DateTime.parse(row['created_at'] as String).toLocal(),
      foodItem: row['payload']?['food'] != null
          ? _foodItemFromPayload(Map<String, dynamic>.from(row['payload']['food'] as Map))
          : null,
      orderSummary: row['payload']?['order'] != null
          ? _orderSummaryFromPayload(Map<String, dynamic>.from(row['payload']['order'] as Map))
          : null,
      prompt: row['payload']?['prompt'] as String?,
    );
  }

  FoodItem _foodItemFromPayload(Map<String, dynamic> payload) {
    return FoodItem(
      id: payload['id'].toString(),
      name: payload['name'] as String,
      description: payload['description'] as String? ?? '',
      imageUrl: payload['image_url'] as String? ?? '',
      price: (payload['price'] as num).toDouble(),
      category: payload['category'] as String? ?? 'Mains',
      tags: (payload['tags'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      restaurantName: payload['restaurant_name'] as String?,
    );
  }

  OrderSummary _orderSummaryFromPayload(Map<String, dynamic> payload) {
    return OrderSummary(
      orderId: payload['order_id'] as String,
      items: (payload['items'] as List)
          .map((i) => _orderItemFromPayload(Map<String, dynamic>.from(i as Map)))
          .toList(),
      subtotal: (payload['subtotal'] as num).toDouble(),
      tax: (payload['tax'] as num).toDouble(),
      deliveryFee: (payload['delivery_fee'] as num).toDouble(),
      total: (payload['total'] as num).toDouble(),
      minOrder: (payload['min_order'] as num?)?.toDouble() ?? 0,
      status: payload['status'] as String? ?? 'pending',
      estimatedDelivery: payload['estimated_delivery'] != null
          ? DateTime.tryParse(payload['estimated_delivery'] as String)?.toLocal()
          : null,
    );
  }

  OrderItem _orderItemFromPayload(Map<String, dynamic> payload) {
    return OrderItem(
      foodItem: FoodItem(
        id: payload['food_item_id'] as String,
        name: payload['name'] as String,
        description: '',
        imageUrl: payload['image_url'] as String? ?? '',
        price: (payload['unit_price'] as num).toDouble(),
        category: payload['category'] as String? ?? 'Mains',
        tags: const [],
      ),
      quantity: payload['quantity'] as int,
    );
  }

  MessageSender _parseSender(String role) {
    switch (role) {
      case 'user':
        return MessageSender.user;
      case 'assistant':
        return MessageSender.assistant;
      default:
        return MessageSender.system;
    }
  }

  MessageType _parseType(String type) {
    switch (type) {
      case 'food_card':
        return MessageType.foodCard;
      case 'order_details':
        return MessageType.orderDetails;
      case 'order_confirmation':
        return MessageType.orderConfirmation;
      default:
        return MessageType.text;
    }
  }
}

class ZoRemoteResult {
  final String message;
  final MessageType type;
  /// Conversation phase the agent left the session in (server-owned).
  final String phase;
  final FoodItem? food;
  final OrderSummary? order;
  final bool alreadySaved;

  /// e.g. `delivery_details`: the app must collect something first.
  final String? prompt;

  /// The chat's name after this turn (the order, or what they're after).
  final String? title;

  const ZoRemoteResult({
    required this.message,
    this.type = MessageType.text,
    this.phase = '',
    this.food,
    this.order,
    this.alreadySaved = false,
    this.prompt,
    this.title,
  });
}
