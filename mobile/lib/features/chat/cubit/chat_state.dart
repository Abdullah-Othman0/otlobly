part of 'chat_cubit.dart';

enum ChatStep { chatting, suggesting, reviewingOrder, placingOrder, confirmed }

class ChatState extends Equatable {
  final List<ChatMessage> messages;
  final bool isLoading;
  final String? errorMessage;
  final FoodItem? suggestedFood;
  final OrderSummary? currentOrder;
  final ChatStep step;
  final List<ChatSession> sessions;
  final ChatSession? activeSession;

  const ChatState({
    this.messages = const [],
    this.isLoading = false,
    this.errorMessage,
    this.suggestedFood,
    this.currentOrder,
    this.step = ChatStep.chatting,
    this.sessions = const [],
    this.activeSession,
  });

  ChatState copyWith({
    List<ChatMessage>? messages,
    bool? isLoading,
    String? errorMessage,
    FoodItem? suggestedFood,
    OrderSummary? currentOrder,
    ChatStep? step,
    List<ChatSession>? sessions,
    ChatSession? activeSession,
  }) {
    return ChatState(
      messages: messages ?? this.messages,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage,
      suggestedFood: suggestedFood,
      currentOrder: currentOrder,
      step: step ?? this.step,
      sessions: sessions ?? this.sessions,
      activeSession: activeSession ?? this.activeSession,
    );
  }

  @override
  List<Object?> get props => [
        messages,
        isLoading,
        errorMessage,
        suggestedFood,
        currentOrder,
        step,
        sessions,
        activeSession,
      ];
}
