import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/money.dart';
import '../../data/chat_models.dart';
import '../../../../core/l10n/lang_cubit.dart';

class ChatBubble extends StatelessWidget {
  final ChatMessage message;
  final bool showTimestamp;
  final bool interactive;
  final VoidCallback? onAccept;
  final VoidCallback? onDeny;
  final VoidCallback? onConfirmOrder;
  final void Function(String itemName, int quantity)? onQuantityChanged;
  final VoidCallback? onAddMore;
  final VoidCallback? onViewOrders;

  /// Opens the delivery screen when Zo asked for a location.
  final VoidCallback? onSetDelivery;
  final bool orderLoading;

  const ChatBubble({
    super.key,
    required this.message,
    this.showTimestamp = true,
    this.interactive = false,
    this.onAccept,
    this.onDeny,
    this.onConfirmOrder,
    this.onQuantityChanged,
    this.onAddMore,
    this.onViewOrders,
    this.onSetDelivery,
    this.orderLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);
    final isUser = message.sender == MessageSender.user;
    final time = DateFormat('HH:mm').format(message.timestamp);

    return Padding(
      padding: EdgeInsetsDirectional.only(top: 10, bottom: 2, start: isUser ? 56 : 16, end: isUser ? 16 : 56),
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
          if (message.prompt == 'delivery_details' && onSetDelivery != null)
            Padding(
              padding: const EdgeInsetsDirectional.only(top: 8, start: 32),
              child: FilledButton.tonalIcon(
                onPressed: onSetDelivery,
                icon: const Icon(Icons.location_on_outlined, size: 18),
                label: Text(context.tr('حدد مكان التوصيل', 'Set delivery location')),
              ),
            ),
          if (showTimestamp)
            Padding(
              padding: EdgeInsetsDirectional.only(top: 4, start: isUser ? 0 : 32, end: isUser ? 4 : 0),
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
        borderRadius: BorderRadiusDirectional.only(
          topStart: const Radius.circular(18),
          topEnd: const Radius.circular(18),
          bottomEnd: Radius.circular(isUser ? 4 : 18),
          bottomStart: Radius.circular(isUser ? 18 : 4),
        ),
      ),
      child: Text(
        message.content,
        style: Theme.of(
          context,
        ).textTheme.bodyLarge?.copyWith(color: isUser ? c.onPrimary : c.onSurface, height: 1.45),
      ),
    );
  }

  /// Chat-native suggestion: Zo's words first, dish as a quiet attach, quick replies as chips.
  Widget _buildFoodSuggestion(BuildContext context) {
    final c = AppColors.of(context);
    final theme = Theme.of(context);
    final item = message.foodItem;
    if (item == null) return _buildTextBubble(context, false);

    final place = item.restaurantName?.isNotEmpty == true ? item.restaurantName! : context.tr('المطعم', 'the restaurant');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: const BorderRadiusDirectional.only(
              topStart: Radius.circular(18),
              topEnd: Radius.circular(18),
              bottomEnd: Radius.circular(18),
              bottomStart: Radius.circular(4),
            ),
          ),
          child: Text(
            message.content,
            style: theme.textTheme.bodyLarge?.copyWith(color: c.onSurface, height: 1.45),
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
                  child:
                      item.imageUrl.isEmpty
                          ? ColoredBox(
                            color: c.surfaceVariant,
                            child: Icon(Icons.restaurant, size: 22, color: c.onSurfaceVariant),
                          )
                          : Image.network(
                            item.imageUrl,
                            fit: BoxFit.cover,
                            errorBuilder:
                                (_, __, ___) => ColoredBox(
                                  color: c.surfaceVariant,
                                  child: Icon(
                                    Icons.restaurant,
                                    size: 22,
                                    color: c.onSurfaceVariant,
                                  ),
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
                    // A description in the other language under the dish name reads
                    // as a different dish, so it shows only when it matches.
                    if (item.description.isNotEmpty &&
                        _hasArabic(item.description) == context.isArabic) ...[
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
              _ChatChip(label: context.tr('اعتمد', 'Sounds good'), filled: true, onTap: onAccept),
              _ChatChip(label: context.tr('غيره', 'Something else'), onTap: onDeny),
            ],
          ),
        ],
      ],
    );
  }

  Widget _buildOrderCard(BuildContext context) {
    final c = AppColors.of(context);
    final theme = Theme.of(context);
    final order = message.orderSummary;
    if (order == null) return const SizedBox.shrink();
    final confirmed = message.type == MessageType.orderConfirmation;
    final editable = interactive && !confirmed;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (message.content.isNotEmpty) ...[
          _buildTextBubble(context, false),
          const SizedBox(height: 6),
        ],
        Container(
          constraints: const BoxConstraints(maxWidth: 340),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: confirmed ? c.primary : c.outlineVariant.withValues(alpha: 0.6),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (confirmed)
                Row(
                  children: [
                    Icon(Icons.check_circle_rounded, size: 18, color: c.primary),
                    const SizedBox(width: 6),
                    Text(
                      context.tr('طلب رقم', 'Order') + ' ${order.orderId.substring(0, order.orderId.length.clamp(0, 8)).toUpperCase()}',
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: c.primary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                )
              else
                Text(
                  context.tr('طلبك', 'Your order'),
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: c.onBackground,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              const SizedBox(height: 12),
              ...order.items.map(
                (item) => _OrderLine(item: item, editable: editable, onChanged: onQuantityChanged),
              ),
              Divider(height: 20, color: c.outlineVariant),
              // Every charge visible before the button, never after it.
              _priceRow(context, context.tr('الأكل', 'Food'), order.subtotal),
              const SizedBox(height: 4),
              // Egyptian menu prices include VAT; a "Tax EGP 0" row is noise.
              if (order.tax > 0) ...[
                _priceRow(context, context.tr('الضريبة', 'Tax'), order.tax),
                const SizedBox(height: 4),
              ],
              _priceRow(context, context.tr('التوصيل', 'Delivery'), order.deliveryFee),
              const SizedBox(height: 8),
              _priceRow(context, context.tr('الإجمالي', 'Total'), order.total, emphasize: true),
              // Say it before the tap, not after a refusal.
              if (editable && order.subtotal < order.minOrder) ...[
                const SizedBox(height: 8),
                Text(
                  context.tr(
                    'أقل طلب ${egp(order.minOrder)}، زود ${egp(order.minOrder - order.subtotal)} كمان',
                    'Minimum order ${egp(order.minOrder)}. Add ${egp(order.minOrder - order.subtotal)} more.',
                  ),
                  style: theme.textTheme.bodySmall?.copyWith(color: c.error),
                ),
              ],
              if (order.estimatedDelivery != null) ...[
                const SizedBox(height: 10),
                Row(
                  children: [
                    Icon(Icons.schedule_rounded, size: 14, color: c.onSurfaceVariant),
                    const SizedBox(width: 6),
                    Text(
                      // Every order is delivered by the restaurant's rider.
                      context.tr(
                        'هيوصل حوالي ${DateFormat('h:mm').format(order.estimatedDelivery!)}',
                        'Arrives around ${DateFormat('h:mm a', 'en').format(order.estimatedDelivery!)}',
                      ),
                      style: theme.textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                    ),
                  ],
                ),
              ],
              if (editable) ...[
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: FilledButton(
                    onPressed:
                        orderLoading
                            ? null
                            : () {
                              HapticFeedback.mediumImpact();
                              onConfirmOrder?.call();
                            },
                    style: FilledButton.styleFrom(
                      backgroundColor: c.primary,
                      foregroundColor: c.onPrimary,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    child:
                        orderLoading
                            ? SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: c.onPrimary),
                            )
                            // The amount sits on the button: no surprise at the tap.
                            : Text(context.tr('اطلب · ${egp(order.total)} كاش', 'Order · ${egp(order.total)} cash')),
                  ),
                ),
                const SizedBox(height: 4),
                Center(
                  child: TextButton(
                    onPressed: orderLoading ? null : onAddMore,
                    child: Text(
                      context.tr('زود حاجة تانية', 'Add something else'),
                      style: theme.textTheme.labelLarge?.copyWith(color: c.onSurfaceVariant),
                    ),
                  ),
                ),
              ],
              if (confirmed && onViewOrders != null) ...[
                const SizedBox(height: 12),
                // No fixed height: the theme's button padding clipped the label.
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: onViewOrders,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: c.primary,
                      side: BorderSide(color: c.outline),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    child: Text(context.tr('تابع طلبك', 'Track your order')),
                  ),
                ),
              ],
            ],
          ),
        ),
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
          egp(amount),
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: emphasize ? c.primary : c.onSurfaceVariant,
            fontWeight: emphasize ? FontWeight.w600 : FontWeight.w400,
          ),
        ),
      ],
    );
  }
}

/// One line of the order: thumbnail, name, unit price, quantity stepper.
class _OrderLine extends StatelessWidget {
  final OrderItem item;
  final bool editable;
  final void Function(String itemName, int quantity)? onChanged;

  const _OrderLine({required this.item, required this.editable, this.onChanged});

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final theme = Theme.of(context);
    final food = item.foodItem;

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: SizedBox(
              width: 40,
              height: 40,
              child:
                  food.imageUrl.isEmpty
                      ? ColoredBox(
                        color: c.surfaceVariant,
                        child: Icon(Icons.restaurant, size: 16, color: c.onSurfaceVariant),
                      )
                      : Image.network(
                        food.imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder:
                            (_, __, ___) => ColoredBox(
                              color: c.surfaceVariant,
                              child: Icon(Icons.restaurant, size: 16, color: c.onSurfaceVariant),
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
                  food.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: c.onBackground,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                Text(
                  egp(item.totalPrice),
                  style: theme.textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                ),
              ],
            ),
          ),
          if (editable)
            _QuantityStepper(
              quantity: item.quantity,
              onChanged: (q) => onChanged?.call(food.name, q),
            )
          else
            Text(
              '×${item.quantity}',
              style: theme.textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
            ),
        ],
      ),
    );
  }
}

class _QuantityStepper extends StatelessWidget {
  final int quantity;
  final ValueChanged<int> onChanged;

  const _QuantityStepper({required this.quantity, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Container(
      decoration: BoxDecoration(
        border: Border.all(color: c.outlineVariant),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StepperButton(
            // One is the floor for "less"; removing is its own explicit icon.
            icon: quantity > 1 ? Icons.remove_rounded : Icons.delete_outline_rounded,
            semanticLabel: quantity > 1 ? context.tr('شيل واحد', 'Remove one') : context.tr('شيل الطبق', 'Remove dish'),
            onTap: () => onChanged(quantity - 1),
          ),
          SizedBox(
            width: 24,
            child: Text(
              '$quantity',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: c.onBackground, fontWeight: FontWeight.w600),
            ),
          ),
          _StepperButton(
            icon: Icons.add_rounded,
            semanticLabel: context.tr('زود واحد', 'Add one'),
            onTap: quantity >= 20 ? null : () => onChanged(quantity + 1),
          ),
        ],
      ),
    );
  }
}

class _StepperButton extends StatelessWidget {
  final IconData icon;
  final String semanticLabel;
  final VoidCallback? onTap;

  const _StepperButton({required this.icon, required this.semanticLabel, this.onTap});

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Semantics(
      button: true,
      label: semanticLabel,
      child: InkWell(
        onTap:
            onTap == null
                ? null
                : () {
                  HapticFeedback.selectionClick();
                  onTap!();
                },
        customBorder: const CircleBorder(),
        // 44dp: the smallest target a thumb hits reliably.
        child: SizedBox(
          width: 44,
          height: 44,
          child: Icon(
            icon,
            size: 18,
            color: onTap == null ? c.onSurfaceVariant.withValues(alpha: 0.4) : c.onBackground,
          ),
        ),
      ),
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
    // Disabled chips stay in place but read as unavailable, so the layout does
    // not jump while a turn is in flight.
    return Opacity(
      opacity: onTap == null ? 0.45 : 1,
      child: Material(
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
      ),
    );
  }
}

final _arabicChars = RegExp(r'[\u0600-\u06FF]');
bool _hasArabic(String text) => _arabicChars.hasMatch(text);
