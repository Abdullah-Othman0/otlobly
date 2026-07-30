import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';

import '../../../core/constants/api_config.dart';
import '../../../core/constants/supabase_config.dart';
import '../../../shared/models/app_models.dart' as app;
import 'chat_models.dart';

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
        .order('created_at');

    if ((rows as List).isEmpty) return _welcomeMessages();
    return rows.map((r) => _messageFromRow(r)).toList();
  }

  /// Core loop: NestJS extract → rank → explain → log.
  Future<ZoRemoteResult?> recommend(String query, {String? sessionId}) async {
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
        body: jsonEncode({'content': query}),
      ).timeout(const Duration(seconds: 60));
    } on TimeoutException {
      throw Exception('Zo is still waking up. Give it a moment and try again.');
    }

    if (res.statusCode == 401) {
      throw Exception('Your session expired. Please sign in again.');
    }
    // Any 2xx: NestJS answers POST with 201 by default, not 200.
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Zo could not answer just now (${res.statusCode}). Try again.');
    }
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (body['error'] != null) throw Exception(body['error'].toString());
    // server wraps responses in { data, success, timestamp }
    final data = (body['data'] is Map ? body['data'] : body) as Map<String, dynamic>;

    FoodItem? food;
    final f = data['food'];
    if (f is Map) {
      food = FoodItem(
        id: f['id'].toString(),
        name: f['name'] as String,
        description: f['description'] as String? ?? '',
        imageUrl: f['image_url'] as String? ?? '',
        price: (f['price'] as num).toDouble(),
        category: f['category'] as String? ?? 'Mains',
        tags: (f['tags'] as List?)?.map((e) => e.toString()).toList() ?? const [],
        restaurantName: f['restaurant_name'] as String? ?? 'Zawq',
      );
    }

    return ZoRemoteResult(
      message: data['message'] as String? ?? 'Here is something you might like.',
      food: food,
      // messages already persisted by the edge function
      alreadySaved: true,
    );
  }

  Future<void> setRecommendationOutcome(String menuItemId, String outcome) async {
    if (!_isLive) return;
    final c = client;
    if (c == null) return;
    await c.rpc('set_recommendation_outcome', params: {
      'p_menu_item_id': menuItemId,
      'p_outcome': outcome,
    });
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

  Future<List<ChatMessage>> getSessionMessages(String sessionId) async {
    if (!_isLive) return const [];
    final c = client;
    if (c == null) return const [];

    final rows = await c
        .from('chat_messages')
        .select()
        .eq('session_id', sessionId)
        .order('created_at');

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

  Future<OrderSummary> placeOrder(OrderSummary order, {String? sessionId}) async {
    if (!_isLive) {
      await Future.delayed(const Duration(milliseconds: 600));
      return order.copyWith(status: 'confirmed');
    }
    final c = client;
    if (c == null) throw Exception('Supabase not configured');

    final userId = c.auth.currentUser?.id;
    if (userId == null) throw Exception('User not authenticated');

    // ensure users row
    await c.from('users').upsert({
      'id': userId,
      'email': c.auth.currentUser?.email,
    });

    String? restaurantId;
    if (order.items.isNotEmpty) {
      final mid = order.items.first.foodItem.id;
      final mi = await c.from('menu_items').select('restaurant_id').eq('id', mid).maybeSingle();
      restaurantId = mi?['restaurant_id']?.toString();
    }

    final inserted = await c
        .from('orders')
        .insert({
          'user_id': userId,
          'restaurant_id': restaurantId,
          'status': 'placed',
          'fulfillment_type': 'vendor_delivery',
          'subtotal': order.subtotal,
          'tax': order.tax,
          'delivery_fee': order.deliveryFee,
          'total': order.total,
          'estimated_delivery': order.estimatedDelivery?.toIso8601String(),
        })
        .select()
        .single();

    final orderId = inserted['id'] as String;

    for (final item in order.items) {
      await c.from('order_items').insert({
        'order_id': orderId,
        'menu_item_id': item.foodItem.id,
        'name': item.foodItem.name,
        'qty': item.quantity,
        'price_at_order': item.foodItem.price,
      });
      await setRecommendationOutcome(item.foodItem.id, 'ordered');
    }

    await saveMessage(
      role: 'assistant',
      content: 'Your order has been placed!',
      type: 'order_confirmation',
      sessionId: sessionId,
      payload: {
        'order': {
          'order_id': orderId,
          'items': [
            for (final item in order.items)
              {
                'food_item_id': item.foodItem.id,
                'name': item.foodItem.name,
                'quantity': item.quantity,
                'unit_price': item.foodItem.price,
                'image_url': item.foodItem.imageUrl,
                'category': item.foodItem.category,
              },
          ],
          'subtotal': order.subtotal,
          'tax': order.tax,
          'delivery_fee': order.deliveryFee,
          'total': order.total,
          'status': 'placed',
        },
      },
    );

    return order.copyWith(orderId: orderId, status: 'placed');
  }

  Future<List<app.Order>> getOrders() async {
    if (!_isLive) return [];
    final c = client;
    if (c == null) return [];

    final userId = c.auth.currentUser?.id;
    if (userId == null) return [];

    final rows = await c
        .from('orders')
        .select('*, order_items(*), restaurants(name)')
        .eq('user_id', userId)
        .order('created_at', ascending: false);

    return (rows as List).map((r) {
      final createdAt = DateTime.parse(r['created_at'] as String);
      final restaurantName =
          (r['restaurants'] is Map ? r['restaurants']['name'] as String? : null) ??
              'Zawq';
      return app.Order(
        id: r['id'].toString(),
        orderId: (r['id'] as String).substring(0, 8).toUpperCase(),
        restaurantId: r['restaurant_id']?.toString() ?? '',
        restaurantName: restaurantName,
        restaurantImageUrl:
            'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=400',
        items: (r['order_items'] as List)
            .map(
              (i) => app.OrderItem(
                foodItem: app.FoodItem(
                  id: i['menu_item_id']?.toString() ?? '',
                  name: i['name'] as String,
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
            ? DateTime.parse(r['estimated_delivery'] as String)
            : createdAt,
        deliveryAddress: '',
        paymentMethod: 'Card',
      );
    }).toList();
  }

  List<ChatMessage> _welcomeMessages() => [
        ChatMessage(
          id: uuid.v4(),
          content:
              'Hi, I\'m Zo. 🍽️\nTell me what you\'re craving and I\'ll find the perfect food for you.',
          sender: MessageSender.assistant,
          type: MessageType.text,
          timestamp: DateTime.now().subtract(const Duration(minutes: 1)),
        ),
        ChatMessage(
          id: uuid.v4(),
          content: 'Try: "I want something spicy" or "burger under 20".',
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
      timestamp: DateTime.parse(row['created_at'] as String),
      foodItem: row['payload']?['food'] != null
          ? _foodItemFromPayload(Map<String, dynamic>.from(row['payload']['food'] as Map))
          : null,
      orderSummary: row['payload']?['order'] != null
          ? _orderSummaryFromPayload(Map<String, dynamic>.from(row['payload']['order'] as Map))
          : null,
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
      status: payload['status'] as String? ?? 'pending',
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
  final FoodItem? food;
  final bool alreadySaved;

  const ZoRemoteResult({
    required this.message,
    this.food,
    this.alreadySaved = false,
  });
}
