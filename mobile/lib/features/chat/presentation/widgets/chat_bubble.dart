import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/app_colors.dart';
import '../../data/chat_models.dart';

class ChatBubble extends StatelessWidget {
  final ChatMessage message;
  final bool showTimestamp;
  final bool interactive;
  final VoidCallback? onAccept;
  final VoidCallback? onDeny;
  final VoidCallback? onConfirmOrder;
  final VoidCallback? onEditOrder;
  final bool orderLoading;

  const ChatBubble({
    super.key,
    required this.message,
    this.showTimestamp = true,
    this.interactive = false,
    this.onAccept,
    this.onDeny,
    this.onConfirmOrder,
    this.onEditOrder,
    this.orderLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);
    final isUser = message.sender == MessageSender.user;
    final time = DateFormat('HH:mm').format(message.timestamp);

    return Padding(
      padding: EdgeInsets.only(
        top: 10,
        bottom: 2,
        left: isUser ? 56 : 16,
        right: isUser ? 16 : 56,
      ),
      child: Column(
        crossAxisAlignment: isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: isUser ? MainAxisAlignment.end : MainAxisAlignment.start,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (!isUser) ...[
                CircleAvatar(
                  radius: 12,
                  backgroundColor: c.primaryContainer,
                  child: Icon(Icons.restaurant_menu, size: 13, color: c.primary),
                ),
                const SizedBox(width: 8),
              ],
              Flexible(child: _buildBubbleContent(context, isUser)),
            ],
          ),
          if (showTimestamp)
            Padding(
              padding: EdgeInsets.only(top: 4, left: isUser ? 0 : 32, right: isUser ? 4 : 0),
              child: Text(
                time,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: c.onSurfaceVariant.withValues(alpha: 0.45),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildBubbleContent(BuildContext context, bool isUser) {
    switch (message.type) {
      case MessageType.foodCard:
        return _buildFoodSuggestion(context);
      case MessageType.orderDetails:
      case MessageType.orderConfirmation:
        return _buildOrderCard(context);
      case MessageType.text:
        return _buildTextBubble(context, isUser);
    }
  }

  Widget _buildTextBubble(BuildContext context, bool isUser) {
    final c = AppColors.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: isUser ? c.primary : c.surface,
        borderRadius: BorderRadius.circular(18).copyWith(
          bottomRight: isUser ? const Radius.circular(4) : null,
          bottomLeft: !isUser ? const Radius.circular(4) : null,
        ),
      ),
      child: Text(
        message.content,
        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
              color: isUser ? c.onPrimary : c.onSurface,
              height: 1.45,
            ),
      ),
    );
  }

  /// Chat-native suggestion: Zo's words first, dish as a quiet attach, quick replies as chips.
  Widget _buildFoodSuggestion(BuildContext context) {
    final c = AppColors.of(context);
    final theme = Theme.of(context);
    final item = message.foodItem;
    if (item == null) return _buildTextBubble(context, false);

    final place = item.restaurantName?.isNotEmpty == true ? item.restaurantName! : 'menu';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: const BorderRadius.only(
              topLeft: Radius.circular(18),
              topRight: Radius.circular(18),
              bottomRight: Radius.circular(18),
              bottomLeft: Radius.circular(4),
            ),
          ),
          child: Text(
            message.content,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: c.onSurface,
              height: 1.45,
            ),
          ),
        ),
        const SizedBox(height: 6),
        Container(
          constraints: const BoxConstraints(maxWidth: 300),
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: c.outlineVariant.withValues(alpha: 0.6)),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(
                  width: 56,
                  height: 56,
                  child: item.imageUrl.isEmpty
                      ? ColoredBox(
                          color: c.surfaceVariant,
                          child: Icon(Icons.restaurant, size: 22, color: c.onSurfaceVariant),
                        )
                      : Image.network(
                          item.imageUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => ColoredBox(
                            color: c.surfaceVariant,
                            child: Icon(Icons.restaurant, size: 22, color: c.onSurfaceVariant),
                          ),
                        ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: c.onBackground,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${item.formattedPrice} · $place',
                      style: theme.textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                    ),
                    if (item.description.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        item.description,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: c.onSurfaceVariant.withValues(alpha: 0.9),
                          height: 1.3,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        if (interactive) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              _ChatChip(label: 'Sounds good', filled: true, onTap: onAccept),
              _ChatChip(label: 'Not this', onTap: onDeny),
            ],
          ),
        ],
      ],
    );
  }

  Widget _buildOrderCard(BuildContext context) {
    final c = AppColors.of(context);
    final order = message.orderSummary;
    if (order == null) return const SizedBox.shrink();
    final confirmed = message.type == MessageType.orderConfirmation;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (message.content.isNotEmpty) ...[
          _buildTextBubble(context, false),
          const SizedBox(height: 6),
        ],
        Container(
          constraints: const BoxConstraints(maxWidth: 320),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: confirmed ? c.primaryContainer : c.outlineVariant.withValues(alpha: 0.6),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                confirmed ? 'Order #${order.orderId}' : 'Quick check before I place it',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: confirmed ? c.primary : c.onBackground,
                      fontWeight: FontWeight.w600,
                    ),
              ),
              const SizedBox(height: 10),
              ...order.items.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${item.quantity}× ${item.foodItem.name}',
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onBackground),
                        ),
                      ),
                      Text(
                        '\$${item.totalPrice.toStringAsFixed(2)}',
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                              color: c.onBackground,
                              fontWeight: FontWeight.w500,
                            ),
                      ),
                    ],
                  ),
                ),
              ),
              Divider(height: 18, color: c.outlineVariant),
              _priceRow(context, 'Total', order.total, emphasize: true),
              if (order.estimatedDelivery != null)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    'Around ${DateFormat('HH:mm').format(order.estimatedDelivery!)}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                  ),
                ),
            ],
          ),
        ),
        if (interactive && !confirmed) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              _ChatChip(
                label: orderLoading ? 'Placing…' : 'Place it',
                filled: true,
                onTap: orderLoading ? null : onConfirmOrder,
              ),
              _ChatChip(label: 'Change something', onTap: orderLoading ? null : onEditOrder),
            ],
          ),
        ],
      ],
    );
  }

  Widget _priceRow(BuildContext context, String label, double amount, {bool emphasize = false}) {
    final c = AppColors.of(context);
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: emphasize ? c.onBackground : c.onSurfaceVariant,
                fontWeight: emphasize ? FontWeight.w600 : FontWeight.w400,
              ),
        ),
        Text(
          '\$${amount.toStringAsFixed(2)}',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: emphasize ? c.primary : c.onBackground,
                fontWeight: FontWeight.w600,
              ),
        ),
      ],
    );
  }
}

class _ChatChip extends StatelessWidget {
  final String label;
  final bool filled;
  final VoidCallback? onTap;

  const _ChatChip({required this.label, this.filled = false, this.onTap});

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Material(
      color: filled ? c.primary : c.surface,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            border: filled ? null : Border.all(color: c.outline),
          ),
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
                  color: filled ? c.onPrimary : c.onSurface,
                  fontWeight: FontWeight.w500,
                ),
          ),
        ),
      ),
    );
  }
}
