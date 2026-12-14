import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/models/app_models.dart' as models;
import '../../../../core/l10n/lang_cubit.dart';

class NotificationTile extends StatelessWidget {
  final models.AppNotification notification;
  final VoidCallback onTap;

  const NotificationTile({
    super.key,
    required this.notification,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);
    final iconData = _getIconForType(notification.type);
    final iconColor = _getColorForType(c, notification.type);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: notification.isRead ? c.surface : c.primaryContainer.withValues(alpha: 0.3),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: iconColor.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  iconData,
                  color: iconColor,
                  size: 18,
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            notification.title,
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: c.onBackground,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                        Text(
                          _formatTime(notification.createdAt),
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: c.onSurfaceVariant.withValues(alpha: 0.7),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      notification.body,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: c.onSurfaceVariant,
                        height: 1.5,
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              if (!notification.isRead)
                Container(
                  width: 6,
                  height: 6,
                  margin: const EdgeInsets.only(top: 6),
                  decoration: BoxDecoration(
                    color: c.primary,
                    shape: BoxShape.circle,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  static IconData _getIconForType(String type) {
    switch (type) {
      case 'order_delivered':
        return Icons.check_circle_rounded;
      case 'out_for_delivery':
        return Icons.local_shipping_rounded;
      case 'order_confirmed':
        return Icons.receipt_rounded;
      case 'new_restaurant':
        return Icons.restaurant_rounded;
      case 'promo':
        return Icons.local_offer_rounded;
      case 'driver_arriving':
        return Icons.directions_bike_rounded;
      case 'loyalty':
        return Icons.star_rounded;
      default:
        return Icons.notifications_rounded;
    }
  }

  static Color _getColorForType(AppColors c, String type) {
    switch (type) {
      case 'order_delivered':
        return c.primary;
      case 'out_for_delivery':
        return c.secondary;
      case 'order_confirmed':
        return c.primary;
      case 'new_restaurant':
        return c.tertiary;
      case 'promo':
        return c.secondary;
      case 'driver_arriving':
        return c.primary;
      case 'loyalty':
        return c.secondary;
      default:
        return c.onSurfaceVariant;
    }
  }

  String _formatTime(DateTime dateTime) {
    final now = DateTime.now();
    final difference = now.difference(dateTime);

    if (difference.inMinutes < 1) {
      return tr('دلوقتي', 'Just now');
    } else if (difference.inMinutes < 60) {
      return tr('${difference.inMinutes} د', '${difference.inMinutes}m');
    } else if (difference.inHours < 24) {
      return tr('${difference.inHours} س', '${difference.inHours}h');
    } else if (difference.inDays < 7) {
      return tr('${difference.inDays} ي', '${difference.inDays}d');
    } else {
      return DateFormat('MMM d', currentLang.name).format(dateTime);
    }
  }
}
