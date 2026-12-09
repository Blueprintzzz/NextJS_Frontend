// ---------------------------------------------------------------------------
// SSE event types (backend contract)
// ---------------------------------------------------------------------------

export type SseEventType =
  | 'conversation'
  | 'status'
  | 'text'
  | 'quick_replies'
  | 'card'
  | 'confirm'
  | 'error'
  | 'done';

export interface SseConversationEvent {
  type: 'conversation';
  conversationId: string;
}
export interface SseStatusEvent {
  type: 'status';
  text: string;
}
export interface SseTextEvent {
  type: 'text';
  text: string;
}
export interface SseQuickRepliesEvent {
  type: 'quick_replies';
  replies: string[];
}
export interface SseCardEvent {
  type: 'card';
  card: AssistantCard;
}
export interface SseConfirmEvent {
  type: 'confirm';
  confirm: ConfirmSummary;
}
export interface SseErrorEvent {
  type: 'error';
  message: string;
}
export interface SseDoneEvent {
  type: 'done';
  invalidate?: string[];
}

export type SseEvent =
  | SseConversationEvent
  | SseStatusEvent
  | SseTextEvent
  | SseQuickRepliesEvent
  | SseCardEvent
  | SseConfirmEvent
  | SseErrorEvent
  | SseDoneEvent;

// ---------------------------------------------------------------------------
// Card kinds
// ---------------------------------------------------------------------------

export type CardKind =
  | 'package'
  | 'destination'
  | 'vehicle'
  | 'offer'
  | 'booking'
  | 'itinerary'
  | 'generic';

export interface ItineraryDay {
  day: number;
  title: string;
  description: string;
}

export interface AssistantCard {
  kind: CardKind;
  id: string;
  title: string;
  subtitle?: string;
  price?: number;
  currency?: string;
  imageUrl?: string;
  meta?: Record<string, string>;
  link?: string;
  itinerary?: ItineraryDay[];
}

// ---------------------------------------------------------------------------
// Confirm summary
// ---------------------------------------------------------------------------

export interface ConfirmSummary {
  actionId: string;
  title: string;
  rows: Array<{ label: string; value: string }>;
  total?: string;
  currency?: string;
  expiresAt?: string; // ISO
}

// ---------------------------------------------------------------------------
// Chat message
// ---------------------------------------------------------------------------

export type MessageRole = 'user' | 'assistant';

export type ConfirmStatus = 'pending' | 'loading' | 'confirmed' | 'cancelled' | 'failed' | 'expired';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  cards?: AssistantCard[];
  quickReplies?: string[];
  confirm?: ConfirmSummary;
  confirmStatus?: ConfirmStatus;
  confirmError?: string;
  bookingLink?: string; // set after successful confirm
  isStreaming?: boolean;
}

// ---------------------------------------------------------------------------
// Conversation history (GET /ai/conversations)
// ---------------------------------------------------------------------------

export interface ConversationSummary {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}
