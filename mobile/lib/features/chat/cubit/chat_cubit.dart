import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:uuid/uuid.dart';

import '../data/chat_models.dart';
import '../data/chat_repository.dart';
import '../data/supabase_chat_service.dart' show ChatSessionNotFound;
import '../../../core/l10n/lang_cubit.dart';

part 'chat_state.dart';

class ChatCubit extends Cubit<ChatState> {
  final ChatRepository _chatRepository;
  final Uuid _uuid = const Uuid();

  Timer? _quantityDebounce;
  String? _pendingItem;
  int? _pendingQty;

  ChatCubit(this._chatRepository) : super(const ChatState());

  /// Forgets everything about the current account's chat. Called when the
  /// user signs out, so the next account never sends to the old session.
  void reset() {
    _quantityDebounce?.cancel();
    _pendingItem = null;
    _pendingQty = null;
    _lastTurn = null;
    emit(const ChatState());
  }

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

  /// Opening the app starts a fresh chat. The one exception is an order that
  /// is placed and still on its way: then its chat opens, so the customer
  /// lands on the order they're waiting for. Older chats stay in the sidebar.
  Future<void> loadChat() async {
    // Unawaited: wakes the server while history loads and the user types.
    unawaited(_chatRepository.warmup());
    // Start clean: copyWith would keep the previous account's active session
    // when this account has none yet.
    emit(const ChatState(isLoading: true));
    try {
      final sessions = await _chatRepository.getSessions();
      final pendingId = await _pendingOrderSessionId();
      final pending = sessions.where((s) => s.id == pendingId);
      if (pending.isNotEmpty) {
        final session = pending.first;
        final messages = await _chatRepository.getSessionMessages(session.id);
        emit(
          state.copyWith(
            messages: messages,
            sessions: sessions.where((s) => s.id != session.id).toList(),
            activeSession: session,
            isLoading: false,
          ),
        );
      } else {
        // No active session: the first message creates a new one, so the
        // server starts from a clean conversation too.
        emit(state.copyWith(sessions: sessions, isLoading: false));
      }
    } catch (e) {
      emit(state.copyWith(errorMessage: e.toString(), isLoading: false));
    }
  }

  // A failed lookup must not keep the chat from opening; a fresh chat is the
  // safe default.
  Future<String?> _pendingOrderSessionId() async {
    try {
      return await _chatRepository.pendingOrderSessionId();
    } catch (_) {
      return null;
    }
  }

  Future<void> sendMessage(
    String text, {
    String? action,
    Map<String, dynamic>? args,
    bool replay = false,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    _lastTurn = (text: trimmed, action: action, args: args);

    final session = state.activeSession ??
        await _chatRepository.createSession(_titleFrom(trimmed));

    final userMessage = ChatMessage(
      id: _uuid.v4(),
      content: trimmed,
      sender: MessageSender.user,
      type: MessageType.text,
      timestamp: DateTime.now(),
    );

    // A replay re-sends a turn that is already on screen; showing it again
    // reads as if the customer typed it twice.
    final updatedMessages = replay ? state.messages : [...state.messages, userMessage];
    emit(
      state.copyWith(
        messages: updatedMessages,
        isLoading: true,
        // chatting hides the quick replies while the turn is in flight; the
        // cards themselves stay so the agent can keep referring to them.
        step: ChatStep.chatting,
        suggestedFood: state.suggestedFood,
        currentOrder: state.currentOrder,
        errorMessage: null,
        activeSession: session,
      ),
    );

    try {
      ZoResponse response;
      try {
        response = await _chatRepository.askZo(
          trimmed,
          sessionId: session?.id,
          action: action,
          args: args,
          replay: replay,
        );
      } on ChatSessionNotFound {
        // The session is gone or belongs to another account. The server stops
        // before saving anything, so open a fresh one and send the turn once.
        final fresh = await _chatRepository.createSession(_titleFrom(trimmed));
        emit(
          state.copyWith(
            messages: state.messages,
            isLoading: true,
            suggestedFood: state.suggestedFood,
            currentOrder: state.currentOrder,
            activeSession: fresh,
          ),
        );
        response = await _chatRepository.askZo(
          trimmed,
          sessionId: fresh?.id,
          action: action,
          args: args,
          replay: replay,
        );
      }
      _emitResponse(response);
    } catch (e) {
      // Keep the dish and the order draft on screen; only the turn failed.
      emit(
        state.copyWith(
          isLoading: false,
          currentOrder: state.currentOrder,
          suggestedFood: state.suggestedFood,
          step: _stepFrom(
            state.currentOrder != null
                ? 'BUILDING_ORDER'
                : state.suggestedFood != null
                    ? 'VIEWING_RECOMMENDATION'
                    : '',
          ),
          errorMessage: e.toString(),
        ),
      );
    }
  }

  // Quick replies go through the same agent turn as typed text, but carry the
  // action explicitly: a tap is not something the LLM should have to guess.
  Future<void> acceptFood() =>
      sendMessage(tr('اعتمد', 'Sounds good'), action: 'ADD_ITEM');

  Future<void> denyFood() =>
      sendMessage(tr('غيره', 'Something else'), action: 'SHOW_NEXT_RECOMMENDATION');

  Future<void> confirmOrder() =>
      sendMessage(tr('اطلبه', 'Place it'), action: 'CONFIRM_ORDER');

  // The turn Zo could not finish (e.g. it needed a delivery pin). Re-sent once
  // the customer has saved their delivery details.
  ({String text, String? action, Map<String, dynamic>? args})? _lastTurn;

  Future<void> retryLast() async {
    final turn = _lastTurn;
    if (turn == null) return;
    await sendMessage(turn.text, action: turn.action, args: turn.args, replay: true);
  }

  /// Stepper on the order card. The card updates on the tap; the server
  /// reprices in the background and its numbers win.
  void changeQuantity(String itemName, int quantity) {
    final order = state.currentOrder;
    if (order == null) return;
    final qty = quantity.clamp(0, 20);

    final items = order.items
        .map((i) => i.foodItem.name == itemName ? i.copyWith(quantity: qty) : i)
        .where((i) => i.quantity > 0)
        .toList();

    // Emptying the order is a conversation event, not a card edit — let Zo say
    // so instead of leaving the customer with a blank card.
    if (items.isEmpty) {
      _quantityDebounce?.cancel();
      _pendingItem = null;
      unawaited(sendMessage(
        tr('شيله', 'Remove it'),
        action: 'REMOVE_ITEM',
        args: {'item': itemName},
      ));
      return;
    }

    emit(
      state.copyWith(
        messages: state.messages,
        currentOrder: _reprice(order, items),
        suggestedFood: state.suggestedFood,
      ),
    );

    // A different line was mid-edit: flush it before starting a new window.
    if (_pendingItem != null && _pendingItem != itemName) _flushQuantity();
    _pendingItem = itemName;
    _pendingQty = qty;
    _quantityDebounce?.cancel();
    _quantityDebounce = Timer(const Duration(milliseconds: 500), _flushQuantity);
  }

  void _flushQuantity() {
    _quantityDebounce?.cancel();
    final item = _pendingItem;
    final qty = _pendingQty;
    _pendingItem = null;
    if (item == null || qty == null) return;
    unawaited(_sendQuantity(item, qty));
  }

  Future<void> _sendQuantity(String item, int qty) async {
    try {
      final response = await _chatRepository.askZo(
        'quantity',
        sessionId: state.activeSession?.id,
        action: 'UPDATE_ITEM',
        args: {'item': item, 'qty': qty},
        silent: true,
      );
      // Silent turns never speak; they only correct the card.
      emit(
        state.copyWith(
          messages: state.messages,
          currentOrder: response.order ?? state.currentOrder,
          suggestedFood: state.suggestedFood,
          step: _stepFrom(response.phase),
        ),
      );
    } catch (e) {
      // A failed edit must not swallow the card the customer is looking at.
      emit(
        state.copyWith(
          messages: state.messages,
          currentOrder: state.currentOrder,
          suggestedFood: state.suggestedFood,
          errorMessage: e.toString(),
        ),
      );
    }
  }

  // ponytail: totals stay server-owned — the client only rescales the numbers
  // the server last sent, it never learns the tax rate or the fee.
  OrderSummary _reprice(OrderSummary order, List<OrderItem> items) {
    final subtotal = items.fold<double>(0, (sum, i) => sum + i.totalPrice);
    final rate = order.subtotal > 0 ? order.tax / order.subtotal : 0.0;
    final tax = subtotal * rate;
    return order.copyWith(
      items: items,
      subtotal: subtotal,
      tax: tax,
      total: subtotal + tax + order.deliveryFee,
    );
  }

  @override
  Future<void> close() {
    _quantityDebounce?.cancel();
    return super.close();
  }

  void _emitResponse(ZoResponse response) {
    final assistantMessage = ChatMessage(
      id: _uuid.v4(),
      content: response.message,
      sender: MessageSender.assistant,
      type: response.type,
      timestamp: DateTime.now(),
      foodItem: response.food,
      orderSummary: response.order,
      prompt: response.prompt,
    );

    final step = _stepFrom(response.phase);
    final current = state.activeSession;
    final title = response.title?.trim();
    // The server names the chat after the order or what they're after; the
    // first message is only a placeholder until then.
    final named = current != null && title != null && title.isNotEmpty && title != current.title
        ? ChatSession(id: current.id, title: title, messages: current.messages)
        : current;
    emit(
      state.copyWith(
        activeSession: named,
        messages: [...state.messages, assistantMessage],
        isLoading: false,
        // The agent may talk without re-sending the card it is talking about,
        // so the last known dish/order stays until the phase moves on.
        suggestedFood: response.food ??
            (step == ChatStep.suggesting ? state.suggestedFood : null),
        currentOrder: response.order ??
            (step == ChatStep.reviewingOrder ? state.currentOrder : null),
        step: step,
      ),
    );
  }

  static ChatStep _stepFrom(String phase) {
    switch (phase) {
      case 'VIEWING_RECOMMENDATION':
        return ChatStep.suggesting;
      case 'BUILDING_ORDER':
      case 'CONFIRMING_ORDER':
        return ChatStep.reviewingOrder;
      case 'ORDER_COMPLETED':
        return ChatStep.confirmed;
      default:
        return ChatStep.chatting;
    }
  }
}
