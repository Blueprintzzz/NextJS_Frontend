export interface AssistantCard {
  type: 'package' | 'destination' | 'experience' | 'vehicle' | 'driver' | 'offer' | 'booking' | 'request';
  id: string;
  title: string;
  subtitle?: string;
  price?: number;
  currency?: string;
  imageUrl?: string;
  meta?: Record<string, string>;
  link?: string;
}

export interface ConfirmCard {
  pendingId: string;
  title: string;
  rows: Array<{ label: string; value: string }>;
  total?: string;
}

export interface AssistantLink {
  label: string;
  url: string;
}

export interface ClientAction {
  type: 'ADD_TO_CART';
  payload: Record<string, unknown>;
}

export interface AssistantRequest {
  conversationId?: string;
  message?: string;
  action?: {
    type: 'confirm' | 'cancel' | 'quick_reply';
    pendingId?: string;
    value?: string;
  };
}

export interface AssistantResponse {
  conversationId: string;
  reply: string;
  cards?: AssistantCard[];
  confirm?: ConfirmCard;
  quickReplies?: string[];
  links?: AssistantLink[];
  clientActions?: ClientAction[];
  done?: boolean;
}

export type MessageRole = 'user' | 'assistant';

export interface ConfirmState {
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
  outcomeText?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  cards?: AssistantCard[];
  confirm?: ConfirmCard;
  confirmState?: ConfirmState;
  quickReplies?: string[];
  links?: AssistantLink[];
}
