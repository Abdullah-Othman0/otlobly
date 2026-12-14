import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/di/injection.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../shared/models/app_models.dart';
import '../../../chat/data/chat_repository.dart';
import '../widgets/order_card.dart';
import '../../../../core/l10n/lang_cubit.dart';

class OrderHistoryPage extends StatefulWidget {
  const OrderHistoryPage({super.key});

  @override
  State<OrderHistoryPage> createState() => _OrderHistoryPageState();
}

class _OrderHistoryPageState extends State<OrderHistoryPage> {
  // Not final: pull-to-refresh swaps it so status changes the restaurant made
  // on Telegram ("On the way") show up without leaving the page.
  late Future<List<Order>> _ordersFuture = sl<ChatRepository>().getOrders();

  Future<void> _refresh() async {
    final next = sl<ChatRepository>().getOrders();
    // Block body: an arrow would return the Future and setState rejects that.
    setState(() {
      _ordersFuture = next;
    });
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      appBar: AppBar(
        title: Text(
          context.tr('طلباتي', 'My orders'),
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
      ),
      body: FutureBuilder<List<Order>>(
        future: _ordersFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator(strokeWidth: 2));
          }
          final orders = snapshot.data ?? const <Order>[];
          if (orders.isEmpty) return _buildEmptyState();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.builder(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
            itemCount: orders.length,
            itemBuilder: (context, index) {
              final order = orders[index];
              return OrderCard(
                order: order,
                onTap: () {},
              ).animate(delay: Duration(milliseconds: 80 * index))
                  .fadeIn(duration: 350.ms)
                  .slideY(begin: 0.12, end: 0);
            },
            ),
          );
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
                Icons.receipt_long_outlined,
                size: 36,
                color: c.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 32),
            Text(
              context.tr('مفيش طلبات لسه', 'No orders yet'),
              style: theme.textTheme.headlineMedium?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              context.tr('أول ما تطلب، طلبك هيظهر هنا', 'Your orders show up here once you order'),
              style: theme.textTheme.bodyLarge?.copyWith(
                color: c.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 40),
            FilledButton(
              onPressed: () => context.go('/chat'),
              style: FilledButton.styleFrom(
                backgroundColor: c.primary,
                foregroundColor: c.onPrimary,
                padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: Text(context.tr('اطلب دلوقتي', 'Order now')),
            ),
          ],
        ),
      ),
    );
  }
}
