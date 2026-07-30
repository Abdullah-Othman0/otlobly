import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/models/app_models.dart' as models;
import '../widgets/notification_tile.dart';

class NotificationsPage extends StatefulWidget {
  const NotificationsPage({super.key});

  @override
  State<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends State<NotificationsPage> {
  final List<models.AppNotification> _notifications = [
    models.AppNotification(
      id: '1',
      title: 'Order Delivered',
      body: 'Your order from Sakura Sushi has been delivered. Enjoy your meal!',
      type: 'order_delivered',
      isRead: false,
      createdAt: DateTime.now().subtract(const Duration(minutes: 30)),
    ),
    models.AppNotification(
      id: '2',
      title: 'Order Out for Delivery',
      body: 'Your order from Nonna\'s Trattoria is on the way. Track it in real-time.',
      type: 'out_for_delivery',
      isRead: false,
      createdAt: DateTime.now().subtract(const Duration(hours: 2)),
    ),
    models.AppNotification(
      id: '3',
      title: 'Order Confirmed',
      body: 'Your order #ORD-7X9K2M has been confirmed. Estimated delivery: 45 min.',
      type: 'order_confirmed',
      isRead: true,
      createdAt: DateTime.now().subtract(const Duration(days: 1)),
    ),
    models.AppNotification(
      id: '4',
      title: 'New Restaurant Alert',
      body: 'Bangkok Street just opened in your area! Try their famous Pad Thai.',
      type: 'new_restaurant',
      isRead: true,
      createdAt: DateTime.now().subtract(const Duration(days: 2)),
    ),
    models.AppNotification(
      id: '5',
      title: 'Special Offer',
      body: 'Get 20% off your next order from Green Garden. Use code VEGAN20.',
      type: 'promo',
      isRead: true,
      createdAt: DateTime.now().subtract(const Duration(days: 3)),
    ),
    models.AppNotification(
      id: '6',
      title: 'Delivery Update',
      body: 'Your driver is approaching. Please be ready to receive your order.',
      type: 'driver_arriving',
      isRead: true,
      createdAt: DateTime.now().subtract(const Duration(days: 5)),
    ),
    models.AppNotification(
      id: '7',
      title: 'Loyalty Points Earned',
      body: 'You earned 104 points from your last order. Total: 1,247 points!',
      type: 'loyalty',
      isRead: true,
      createdAt: DateTime.now().subtract(const Duration(days: 7)),
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);
    final unreadCount = _notifications.where((n) => !n.isRead).length;

    return Scaffold(
      backgroundColor: c.background,
      appBar: AppBar(
        title: Text(
          'Notifications',
          style: theme.textTheme.headlineMedium?.copyWith(
            fontWeight: FontWeight.w500,
            color: c.onBackground,
          ),
        ),
        backgroundColor: c.background,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          onPressed: () => context.pop(),
          icon: Icon(Icons.arrow_back_ios_new_rounded, color: c.onSurface, size: 18),
        ),
        actions: [
          if (unreadCount > 0)
            TextButton(
              onPressed: _markAllAsRead,
              child: Text(
                'Mark all read',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: c.primary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          const SizedBox(width: 8),
        ],
      ),
      body: _notifications.isEmpty
          ? _buildEmptyState()
          : ListView.builder(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
              itemCount: _notifications.length,
              itemBuilder: (context, index) {
                final notification = _notifications[index];
                return NotificationTile(
                  notification: notification,
                  onTap: () => _markAsRead(notification),
                ).animate(delay: Duration(milliseconds: 50 * index))
                    .fadeIn(duration: 350.ms)
                    .slideY(begin: 0.1, end: 0);
              },
            ),
    );
  }

  Widget _buildEmptyState() {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(40),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 80,
              height: 80,
              decoration: BoxDecoration(
                color: c.surfaceVariant,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.notifications_none_rounded,
                size: 36,
                color: c.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 32),
            Text(
              'No notifications yet',
              style: theme.textTheme.headlineMedium?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'We\'ll notify you about order updates, special offers, and new restaurants',
              style: theme.textTheme.bodyLarge?.copyWith(
                color: c.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }

  void _markAsRead(models.AppNotification notification) {
    setState(() {
      final index = _notifications.indexOf(notification);
      if (index >= 0) {
        _notifications[index] = models.AppNotification(
          id: notification.id,
          title: notification.title,
          body: notification.body,
          type: notification.type,
          isRead: true,
          createdAt: notification.createdAt,
          data: notification.data,
        );
      }
    });
  }

  void _markAllAsRead() {
    setState(() {
      for (int i = 0; i < _notifications.length; i++) {
        if (!_notifications[i].isRead) {
          _notifications[i] = models.AppNotification(
            id: _notifications[i].id,
            title: _notifications[i].title,
            body: _notifications[i].body,
            type: _notifications[i].type,
            isRead: true,
            createdAt: _notifications[i].createdAt,
            data: _notifications[i].data,
          );
        }
      }
    });
  }
}
