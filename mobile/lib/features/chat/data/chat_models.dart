import 'package:equatable/equatable.dart';

import '../../../core/utils/money.dart';

enum MessageSender { user, assistant, system }

enum MessageType { text, foodCard, orderDetails, orderConfirmation }

class ChatMessage extends Equatable {
  final String id;
  final String content;
  final MessageSender sender;
  final MessageType type;
  final DateTime timestamp;
  final FoodItem? foodItem;
  final List<FoodItem>? foodItems;
  final OrderSummary? orderSummary;

  /// Set when Zo needs something before it can go on, e.g.
  /// `delivery_details` → show a "Set delivery location" button.
  final String? prompt;

  const ChatMessage({
    required this.id,
    required this.content,
    required this.sender,
    this.type = MessageType.text,
    required this.timestamp,
    this.foodItem,
    this.foodItems,
    this.orderSummary,
    this.prompt,
  });

  ChatMessage copyWith({
    String? id,
    String? content,
    MessageSender? sender,
    MessageType? type,
    DateTime? timestamp,
    FoodItem? foodItem,
    List<FoodItem>? foodItems,
    OrderSummary? orderSummary,
  }) {
    return ChatMessage(
      id: id ?? this.id,
      content: content ?? this.content,
      sender: sender ?? this.sender,
      type: type ?? this.type,
      timestamp: timestamp ?? this.timestamp,
      foodItem: foodItem ?? this.foodItem,
      foodItems: foodItems ?? this.foodItems,
      orderSummary: orderSummary ?? this.orderSummary,
      prompt: prompt,
    );
  }

  @override
  List<Object?> get props => [
        id,
        content,
        sender,
        type,
        timestamp,
        foodItem,
        foodItems,
        orderSummary,
        prompt,
      ];
}

class FoodItem extends Equatable {
  final String id;
  final String name;
  final String description;
  final String imageUrl;
  final double price;
  final String category;
  final List<String> tags;
  final bool isAvailable;
  final int quantity;
  final String? restaurantName;

  const FoodItem({
    required this.id,
    required this.name,
    required this.description,
    required this.imageUrl,
    required this.price,
    required this.category,
    required this.tags,
    this.isAvailable = true,
    this.quantity = 0,
    this.restaurantName,
  });

  FoodItem copyWith({
    String? id,
    String? name,
    String? description,
    String? imageUrl,
    double? price,
    String? category,
    List<String>? tags,
    bool? isAvailable,
    int? quantity,
    String? restaurantName,
  }) {
    return FoodItem(
      id: id ?? this.id,
      name: name ?? this.name,
      description: description ?? this.description,
      imageUrl: imageUrl ?? this.imageUrl,
      price: price ?? this.price,
      category: category ?? this.category,
      tags: tags ?? this.tags,
      isAvailable: isAvailable ?? this.isAvailable,
      quantity: quantity ?? this.quantity,
      restaurantName: restaurantName ?? this.restaurantName,
    );
  }

  String get formattedPrice => egp(price);

  @override
  List<Object?> get props => [
        id,
        name,
        description,
        imageUrl,
        price,
        category,
        tags,
        isAvailable,
        quantity,
        restaurantName,
      ];
}

class OrderItem extends Equatable {
  final FoodItem foodItem;
  final int quantity;
  final List<String> specialInstructions;

  const OrderItem({
    required this.foodItem,
    required this.quantity,
    this.specialInstructions = const [],
  });

  double get totalPrice => foodItem.price * quantity;

  OrderItem copyWith({
    FoodItem? foodItem,
    int? quantity,
    List<String>? specialInstructions,
  }) {
    return OrderItem(
      foodItem: foodItem ?? this.foodItem,
      quantity: quantity ?? this.quantity,
      specialInstructions: specialInstructions ?? this.specialInstructions,
    );
  }

  @override
  List<Object?> get props => [foodItem, quantity, specialInstructions];
}

class OrderSummary extends Equatable {
  final String orderId;
  final List<OrderItem> items;
  final double subtotal;
  final double tax;
  final double deliveryFee;
  final double total;
  final String status;
  final DateTime? estimatedDelivery;

  /// The restaurant's minimum subtotal; shown on the card while below it.
  final double minOrder;

  const OrderSummary({
    required this.orderId,
    required this.items,
    required this.subtotal,
    required this.tax,
    required this.deliveryFee,
    required this.total,
    this.status = 'pending',
    this.estimatedDelivery,
    this.minOrder = 0,
  });

  OrderSummary copyWith({
    String? orderId,
    List<OrderItem>? items,
    double? subtotal,
    double? tax,
    double? deliveryFee,
    double? total,
    String? status,
    DateTime? estimatedDelivery,
  }) {
    return OrderSummary(
      orderId: orderId ?? this.orderId,
      items: items ?? this.items,
      subtotal: subtotal ?? this.subtotal,
      tax: tax ?? this.tax,
      deliveryFee: deliveryFee ?? this.deliveryFee,
      total: total ?? this.total,
      status: status ?? this.status,
      estimatedDelivery: estimatedDelivery ?? this.estimatedDelivery,
      minOrder: minOrder,
    );
  }

  @override
  List<Object?> get props => [
        orderId,
        items,
        subtotal,
        tax,
        deliveryFee,
        total,
        status,
        estimatedDelivery,
        minOrder,
      ];
}

class UserProfile extends Equatable {
  final String id;
  final String? fullName;
  final List<String> dietaryPreferences;
  final List<String> allergies;

  const UserProfile({
    required this.id,
    this.fullName,
    this.dietaryPreferences = const [],
    this.allergies = const [],
  });

  @override
  List<Object?> get props => [id, fullName, dietaryPreferences, allergies];
}

// Sessions persist to the chat_sessions table in live mode; in simulator
// mode they live in memory only.
class ChatSession extends Equatable {
  final String id;
  final String title;
  final List<ChatMessage> messages;

  const ChatSession({
    required this.id,
    required this.title,
    required this.messages,
  });

  @override
  List<Object?> get props => [id, title, messages];
}
