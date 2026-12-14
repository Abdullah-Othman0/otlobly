import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/money.dart';
import '../../../../shared/models/app_models.dart';
import '../../../../core/l10n/lang_cubit.dart';

class OrderCard extends StatelessWidget {
  final Order order;
  final VoidCallback onTap;

  const OrderCard({
    super.key,
    required this.order,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);
    final statusColor = _getStatusColor(c, order.status);
    final statusText = _getStatusText(order.status);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          margin: const EdgeInsets.only(bottom: 16),
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.network(
                      order.restaurantImageUrl,
                      width: 48,
                      height: 48,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        width: 48,
                        height: 48,
                        color: c.surfaceVariant,
                        child: Icon(Icons.restaurant, color: c.onSurfaceVariant),
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.restaurantName,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: c.onBackground,
                            fontWeight: FontWeight.w500,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          DateFormat('d/M/yyyy').format(order.createdAt),
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(9999),
                    ),
                    child: Text(
                      statusText,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: statusColor,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              ...order.items.take(2).map((item) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${item.quantity}x ${item.foodItem.name}',
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: c.onSurfaceVariant,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Text(
                          egp(item.totalPrice),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.onBackground,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  )),
              if (order.items.length > 2)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    context.tr('+ ${order.items.length - 2} أطباق كمان', '+ ${order.items.length - 2} more dishes'),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: c.onSurfaceVariant,
                    ),
                  ),
                ),
              const SizedBox(height: 16),
              Container(
                height: 1,
                color: c.outlineVariant,
              ),
              const SizedBox(height: 16),
              Text(
                egp(order.total),
                style: theme.textTheme.titleMedium?.copyWith(
                  color: c.onBackground,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // orders.status as the restaurant moves it from Telegram.
  static Color _getStatusColor(AppColors c, String status) {
    switch (status) {
      case 'completed':
        return c.primary;
      case 'confirmed':
      case 'out_for_delivery':
        return c.secondary;
      case 'cancelled':
        return c.error;
      default:
        return c.onSurfaceVariant;
    }
  }

  static String _getStatusText(String status) {
    switch (status) {
      case 'placed':
        return tr('مستني المطعم يقبل', 'Waiting for the restaurant');
      case 'confirmed':
        return tr('بيتحضر', 'Being prepared');
      case 'out_for_delivery':
        return tr('في الطريق', 'On the way');
      case 'completed':
        return tr('وصل', 'Delivered');
      case 'cancelled':
        return tr('اتلغى', 'Cancelled');
      default:
        return status;
    }
  }
}
