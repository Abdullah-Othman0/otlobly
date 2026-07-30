import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:uuid/uuid.dart';

import '../data/chat_models.dart';
import '../data/chat_repository.dart';

part 'chat_state.dart';

class ChatCubit extends Cubit<ChatState> {
  final ChatRepository _chatRepository;
  final Uuid _uuid = const Uuid();

  ChatCubit(this._chatRepository) : super(const ChatState());

  void startNewChat() {
    emit(ChatState(sessions: _archiveCurrent()));
  }

  Future<void> selectSession(String sessionId) async {
    final sessions = _archiveCurrent();
    final matches = sessions.where((s) => s.id == sessionId);
    if (matches.isEmpty) return;
    final selected = matches.first;
    final remaining = sessions.where((s) => s.id != sessionId).toList();

    if (selected.messages.isNotEmpty) {
      emit(ChatState(messages: selected.messages, sessions: remaining, activeSession: selected));
      return;
    }

    emit(ChatState(sessions: remaining, activeSession: selected, isLoading: true));
    try {
      final messages = await _chatRepository.getSessionMessages(sessionId);
      emit(state.copyWith(messages: messages, isLoading: false));
    } catch (e) {
      emit(state.copyWith(isLoading: false, errorMessage: e.toString()));
    }
  }

  // Keeps the current conversation at the top of the list. In live mode the
  // messages are already persisted; attaching them just skips a refetch.
  List<ChatSession> _archiveCurrent() {
    if (state.messages.isEmpty) return state.sessions;
    final archived = ChatSession(
      id: state.activeSession?.id ?? _uuid.v4(),
      title: state.activeSession?.title ?? _titleFrom(_firstUserText()),
      messages: state.messages,
    );
    return [archived, ...state.sessions.where((s) => s.id != archived.id)];
  }

  String _firstUserText() {
    final message = state.messages.firstWhere(
      (m) => m.sender == MessageSender.user,
      orElse: () => state.messages.first,
    );
    return message.content;
  }

  static String _titleFrom(String text) =>
      text.length <= 42 ? text : '${text.substring(0, 42)}…';

  Future<void> loadChat() async {
    // Unawaited: wakes the server while history loads and the user types.
    unawaited(_chatRepository.warmup());
    emit(state.copyWith(isLoading: true, errorMessage: null));
    try {
      final sessions = await _chatRepository.getSessions();
      if (sessions.isNotEmpty) {
        final messages = await _chatRepository.getSessionMessages(sessions.first.id);
        emit(
          state.copyWith(
            messages: messages,
            sessions: sessions.sublist(1),
            activeSession: sessions.first,
            isLoading: false,
          ),
        );
      } else {
        final messages = await _chatRepository.getChatHistory();
        emit(state.copyWith(messages: messages, isLoading: false));
      }
    } catch (e) {
      emit(state.copyWith(errorMessage: e.toString(), isLoading: false));
    }
  }

  Future<void> sendMessage(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;

    final session = state.activeSession ??
        await _chatRepository.createSession(_titleFrom(trimmed));

    final userMessage = ChatMessage(
      id: _uuid.v4(),
      content: trimmed,
      sender: MessageSender.user,
      type: MessageType.text,
      timestamp: DateTime.now(),
    );

    final updatedMessages = [...state.messages, userMessage];
    emit(
      state.copyWith(
        messages: updatedMessages,
        isLoading: true,
        step: ChatStep.chatting,
        suggestedFood: null,
        currentOrder: null,
        errorMessage: null,
        activeSession: session,
      ),
    );

    try {
      final response = await _chatRepository.askZo(trimmed, updatedMessages, sessionId: session?.id);
      _emitResponse(response);
    } catch (e) {
      emit(
        state.copyWith(
          isLoading: false,
          errorMessage: e.toString(),
        ),
      );
    }
  }

  Future<void> acceptFood() async {
    final food = state.suggestedFood;
    if (food == null) return;

    await _chatRepository.openSuggestion(food.id);

    final order = _buildOrderFromFood(food);
    final detailsMessage = ChatMessage(
      id: _uuid.v4(),
      content: 'Here are the order details. Would you like to confirm or edit?',
      sender: MessageSender.assistant,
      type: MessageType.orderDetails,
      timestamp: DateTime.now(),
      orderSummary: order,
    );

    emit(
      state.copyWith(
        messages: [...state.messages, detailsMessage],
        suggestedFood: null,
        currentOrder: order,
        step: ChatStep.reviewingOrder,
      ),
    );
  }

  Future<void> denyFood() async {
    final food = state.suggestedFood;
    if (food != null) {
      await _chatRepository.rejectSuggestion(food.id);
    }

    final message = ChatMessage(
      id: _uuid.v4(),
      content: food == null
          ? 'No worries — what are you in the mood for instead?'
          : 'Got it, I\'ll skip ${food.name} from now on. What else sounds good?',
      sender: MessageSender.assistant,
      type: MessageType.text,
      timestamp: DateTime.now(),
    );

    emit(
      state.copyWith(
        messages: [...state.messages, message],
        suggestedFood: null,
        currentOrder: null,
        step: ChatStep.chatting,
      ),
    );
  }

  void editOrder() {
    final message = ChatMessage(
      id: _uuid.v4(),
      content: 'Sure, what would you like to change about this order?',
      sender: MessageSender.assistant,
      type: MessageType.text,
      timestamp: DateTime.now(),
    );

    emit(
      state.copyWith(
        messages: [...state.messages, message],
        step: ChatStep.chatting,
      ),
    );
  }

  Future<void> confirmOrder() async {
    final order = state.currentOrder;
    if (order == null) return;

    emit(state.copyWith(isLoading: true));

    try {
      final placedOrder = await _chatRepository.placeOrder(order, sessionId: state.activeSession?.id);
      final confirmationMessage = ChatMessage(
        id: _uuid.v4(),
        content: 'Your order has been placed! 🎉',
        sender: MessageSender.assistant,
        type: MessageType.orderConfirmation,
        timestamp: DateTime.now(),
        orderSummary: placedOrder,
      );

      emit(
        state.copyWith(
          messages: [...state.messages, confirmationMessage],
          currentOrder: null,
          step: ChatStep.confirmed,
          isLoading: false,
        ),
      );
    } catch (e) {
      emit(
        state.copyWith(
          isLoading: false,
          errorMessage: e.toString(),
        ),
      );
    }
  }

  void _emitResponse(ZoResponse response) {
    final assistantMessage = ChatMessage(
      id: _uuid.v4(),
      content: response.message,
      sender: MessageSender.assistant,
      type: response.food != null ? MessageType.foodCard : MessageType.text,
      timestamp: DateTime.now(),
      foodItem: response.food,
    );

    emit(
      state.copyWith(
        messages: [...state.messages, assistantMessage],
        isLoading: false,
        suggestedFood: response.food,
        step: response.food != null ? ChatStep.suggesting : ChatStep.chatting,
      ),
    );
  }

  OrderSummary _buildOrderFromFood(FoodItem food) {
    const deliveryFee = 2.99;
    const taxRate = 0.1;
    final subtotal = food.price;
    final tax = subtotal * taxRate;
    final total = subtotal + tax + deliveryFee;

    return OrderSummary(
      orderId: _uuid.v4().substring(0, 8).toUpperCase(),
      items: [
        OrderItem(foodItem: food.copyWith(quantity: 1), quantity: 1),
      ],
      subtotal: subtotal,
      tax: tax,
      deliveryFee: deliveryFee,
      total: total,
      estimatedDelivery: DateTime.now().add(const Duration(minutes: 35)),
    );
  }
}
