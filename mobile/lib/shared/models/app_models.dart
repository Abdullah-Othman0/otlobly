import 'package:equatable/equatable.dart';

import '../../core/utils/money.dart';
import '../../core/l10n/lang_cubit.dart';

class Restaurant extends Equatable {
  final String id;
  final String name;
  final String description;
  final String imageUrl;
  final String cuisine;
  final double rating;
  final int reviewCount;
  final double deliveryTimeMinutes;
  final double deliveryFee;
  final double minimumOrder;
  final bool isOpen;
  final List<String> tags;
  final String address;
  final double latitude;
  final double longitude;
  final Map<String, dynamic> metadata;

  const Restaurant({
    required this.id,
    required this.name,
    required this.description,
    required this.imageUrl,
    required this.cuisine,
    required this.rating,
    required this.reviewCount,
    required this.deliveryTimeMinutes,
    required this.deliveryFee,
    required this.minimumOrder,
    required this.isOpen,
    required this.tags,
    required this.address,
    required this.latitude,
    required this.longitude,
    this.metadata = const {},
  });

  String get formattedRating => rating.toStringAsFixed(1);
  String get formattedDeliveryTime => tr('${deliveryTimeMinutes.toInt()} دقيقة', '${deliveryTimeMinutes.toInt()} min');
  String get formattedDeliveryFee => deliveryFee == 0 ? tr('مجاني', 'Free') : egp(deliveryFee);
  String get formattedMinimumOrder => egp(minimumOrder);

  @override
  List<Object?> get props => [
        id,
        name,
        description,
        imageUrl,
        cuisine,
        rating,
        reviewCount,
        deliveryTimeMinutes,
        deliveryFee,
        minimumOrder,
        isOpen,
        tags,
        address,
        latitude,
        longitude,
      ];

  Restaurant copyWith({
    String? id,
    String? name,
    String? description,
    String? imageUrl,
    String? cuisine,
    double? rating,
    int? reviewCount,
    double? deliveryTimeMinutes,
    double? deliveryFee,
    double? minimumOrder,
    bool? isOpen,
    List<String>? tags,
    String? address,
    double? latitude,
    double? longitude,
    Map<String, dynamic>? metadata,
  }) {
    return Restaurant(
      id: id ?? this.id,
      name: name ?? this.name,
      description: description ?? this.description,
      imageUrl: imageUrl ?? this.imageUrl,
      cuisine: cuisine ?? this.cuisine,
      rating: rating ?? this.rating,
      reviewCount: reviewCount ?? this.reviewCount,
      deliveryTimeMinutes: deliveryTimeMinutes ?? this.deliveryTimeMinutes,
      deliveryFee: deliveryFee ?? this.deliveryFee,
      minimumOrder: minimumOrder ?? this.minimumOrder,
      isOpen: isOpen ?? this.isOpen,
      tags: tags ?? this.tags,
      address: address ?? this.address,
      latitude: latitude ?? this.latitude,
      longitude: longitude ?? this.longitude,
      metadata: metadata ?? this.metadata,
    );
  }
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
  final Map<String, dynamic> metadata;

  const FoodItem({
    required this.id,
    required this.name,
    required this.description,
    required this.imageUrl,
    required this.price,
    required this.category,
    required this.tags,
    required this.isAvailable,
    this.quantity = 0,
    this.metadata = const {},
  });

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
      ];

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
    Map<String, dynamic>? metadata,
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
      metadata: metadata ?? this.metadata,
    );
  }
}

class Order extends Equatable {
  final String id;
  final String orderId;
  final String restaurantId;
  final String restaurantName;
  final String restaurantImageUrl;
  final List<OrderItem> items;
  final double subtotal;
  final double tax;
  final double deliveryFee;
  final double total;
  final String status;
  final DateTime createdAt;
  final DateTime estimatedDelivery;
  final String deliveryAddress;
  final String paymentMethod;
  final Map<String, dynamic> metadata;

  const Order({
    required this.id,
    required this.orderId,
    required this.restaurantId,
    required this.restaurantName,
    required this.restaurantImageUrl,
    required this.items,
    required this.subtotal,
    required this.tax,
    required this.deliveryFee,
    required this.total,
    required this.status,
    required this.createdAt,
    required this.estimatedDelivery,
    required this.deliveryAddress,
    required this.paymentMethod,
    this.metadata = const {},
  });

  @override
  List<Object?> get props => [
        id,
        orderId,
        restaurantId,
        restaurantName,
        restaurantImageUrl,
        items,
        subtotal,
        tax,
        deliveryFee,
        total,
        status,
        createdAt,
        estimatedDelivery,
        deliveryAddress,
        paymentMethod,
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

  @override
  List<Object?> get props => [foodItem, quantity, specialInstructions];
}

class AppNotification extends Equatable {
  final String id;
  final String title;
  final String body;
  final String type;
  final bool isRead;
  final DateTime createdAt;
  final Map<String, dynamic> data;

  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.type,
    required this.isRead,
    required this.createdAt,
    this.data = const {},
  });

  @override
  List<Object?> get props => [id, title, body, type, isRead, createdAt, data];
}

class UserAddress extends Equatable {
  final String id;
  final String label;
  final String street;
  final String city;
  final String state;
  final String zipCode;
  final String country;
  final double latitude;
  final double longitude;
  final bool isDefault;
  final String instructions;

  const UserAddress({
    required this.id,
    required this.label,
    required this.street,
    required this.city,
    required this.state,
    required this.zipCode,
    required this.country,
    required this.latitude,
    required this.longitude,
    this.isDefault = false,
    this.instructions = '',
  });

  String get formattedAddress =>
      '$street, $city, $state $zipCode, $country';

  @override
  List<Object?> get props => [
        id,
        label,
        street,
        city,
        state,
        zipCode,
        country,
        latitude,
        longitude,
        isDefault,
        instructions,
      ];
}

class UserProfile extends Equatable {
  final String id;
  final String name;
  final String email;
  final String phone;
  final String avatarUrl;
  final List<String> dietaryPreferences;
  final List<String> allergies;
  final List<UserAddress> addresses;
  final int loyaltyPoints;
  final String loyaltyTier;

  const UserProfile({
    required this.id,
    required this.name,
    required this.email,
    required this.phone,
    required this.avatarUrl,
    this.dietaryPreferences = const [],
    this.allergies = const [],
    this.addresses = const [],
    this.loyaltyPoints = 0,
    this.loyaltyTier = 'Bronze',
  });

  @override
  List<Object?> get props => [
        id,
        name,
        email,
        phone,
        avatarUrl,
        dietaryPreferences,
        allergies,
        addresses,
        loyaltyPoints,
        loyaltyTier,
      ];
}