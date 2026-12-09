export { AssistantWidget, ChatPanel } from './components/AssistantWidget';
export { useAssistantChat } from './hooks/useAssistantChat';
export { getConversations, getConversation, confirmAction, cancelAction } from './api/assistant.api';
export type {
  AssistantCard,
  ChatMessage,
  ConfirmSummary,
  ConversationSummary,
  SseEvent,
  CardKind,
  ItineraryDay,
} from './types/assistant.types';
