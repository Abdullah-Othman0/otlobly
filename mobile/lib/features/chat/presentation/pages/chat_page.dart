import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../cubit/chat_cubit.dart';
import '../../data/chat_models.dart';
import '../widgets/chat_bubble.dart';
import '../widgets/chat_input_field.dart';
import '../widgets/chat_sidebar.dart';

class ChatPage extends StatefulWidget {
  const ChatPage({super.key});

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final TextEditingController _controller = TextEditingController();
  final FocusNode _focusNode = FocusNode();
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    context.read<ChatCubit>().loadChat();
  }

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _send(String text) {
    if (text.trim().isNotEmpty) {
      context.read<ChatCubit>().sendMessage(text);
      _scrollToBottom();
    }
  }

  void _handleSend() {
    _send(_controller.text);
    _controller.clear();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      drawer: const ChatSidebar(),
      appBar: AppBar(
        title: BlocBuilder<ChatCubit, ChatState>(
          buildWhen: (previous, current) => previous.activeSession != current.activeSession,
          builder: (context, state) {
            return Text(
              state.activeSession?.title ?? 'محادثة جديدة',
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w500,
                color: c.onBackground,
              ),
              overflow: TextOverflow.ellipsis,
            );
          },
        ),
        actions: [
          IconButton(
            onPressed: () => context.read<ChatCubit>().startNewChat(),
            icon: Icon(Icons.edit_square, color: c.textMuted, size: 20),
            tooltip: 'محادثة جديدة',
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: BlocConsumer<ChatCubit, ChatState>(
        listener: (context, state) {
          if (state.errorMessage != null) {
            final lc = AppColors.of(context);
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.errorMessage!),
                behavior: SnackBarBehavior.floating,
                backgroundColor: lc.error,
              ),
            );
          }
          _scrollToBottom();
        },
        builder: (context, state) {
          return Column(
            children: [
              Expanded(
                child: state.messages.isEmpty
                    ? _EmptyState(onSuggestion: _send)
                    : ListView.builder(
                        controller: _scrollController,
                        padding: const EdgeInsets.only(top: 12, bottom: 20),
                        itemCount: state.messages.length,
                        itemBuilder: (context, index) {
                          final message = state.messages[index];
                          // The cards stay live while a turn is in flight so the
                          // spinner lands on the button that was tapped; taps are
                          // dropped meanwhile to prevent a double order.
                          final busy = state.isLoading;
                          final isLatestFood = (state.step == ChatStep.suggesting || busy) &&
                              state.suggestedFood != null &&
                              message.type == MessageType.foodCard &&
                              message.foodItem?.id == state.suggestedFood?.id &&
                              index == state.messages.lastIndexWhere(
                                (m) => m.type == MessageType.foodCard,
                              );
                          final isLatestOrder =
                              (state.step == ChatStep.reviewingOrder || busy) &&
                                  state.currentOrder != null &&
                                  message.type == MessageType.orderDetails &&
                                  index == state.messages.lastIndexWhere(
                                    (m) => m.type == MessageType.orderDetails,
                                  );
                          final cubit = context.read<ChatCubit>();
                          // The live order outranks the copy stored on the
                          // message, so a stepper tap redraws immediately.
                          final shown = isLatestOrder
                              ? message.copyWith(orderSummary: state.currentOrder)
                              : message;
                          return ChatBubble(
                            message: shown,
                            interactive: isLatestFood || isLatestOrder,
                            onAccept: isLatestFood && !busy ? cubit.acceptFood : null,
                            onDeny: isLatestFood && !busy ? cubit.denyFood : null,
                            onConfirmOrder:
                                isLatestOrder && !busy ? cubit.confirmOrder : null,
                            onQuantityChanged:
                                isLatestOrder && !busy ? cubit.changeQuantity : null,
                            onAddMore: isLatestOrder && !busy
                                ? () => _focusNode.requestFocus()
                                : null,
                            onSetDelivery: busy
                                ? null
                                : () async {
                                    // Before the first dish only the pin is needed; phone
                                    // and address are asked once there is an order.
                                    final saved = await context.push<bool>(
                                      message.orderSummary != null
                                          ? '/delivery-details'
                                          : '/delivery-details?pinOnly=1',
                                    );
                                    if (saved == true) cubit.retryLast();
                                  },
                            onViewOrders:
                                message.type == MessageType.orderConfirmation
                                    ? () => context.pushNamed('orders')
                                    : null,
                            orderLoading: busy && isLatestOrder,
                          );
                        },
                      ),
              ),
              ChatInputField(
                controller: _controller,
                focusNode: _focusNode,
                onSend: _handleSend,
                isLoading: state.isLoading,
              ),
            ],
          );
        },
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final ValueChanged<String> onSuggestion;

  const _EmptyState({required this.onSuggestion});

  static const List<String> _suggestions = [
    'عايز حاجة حراقة',
    'عايز كشري',
    'برجر بأقل من 200'
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: c.primary,
                borderRadius: BorderRadius.circular(16),
              ),
              child: const Center(
                child: Icon(
                  Icons.restaurant_menu_rounded,
                  color: Color(0xFFFFFFFF),
                  size: 28,
                ),
              ),
            ),
            const SizedBox(height: 24),
            Text(
              'نفسك في إيه؟',
              style: theme.textTheme.headlineLarge?.copyWith(
                color: c.onBackground,
                letterSpacing: -0.02,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 10),
            Text(
              'قول عايز إيه، نرشحلك، ولو عجبك نطلبهولك.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: c.textMuted,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 28),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.center,
              children: _suggestions.map((suggestion) {
                return InkWell(
                  onTap: () => onSuggestion(suggestion),
                  borderRadius: BorderRadius.circular(9999),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    decoration: BoxDecoration(
                      color: c.surface,
                      border: Border.all(color: c.outline),
                      borderRadius: BorderRadius.circular(9999),
                    ),
                    child: Text(
                      suggestion,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: c.onSurface,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }
}


