'use client';

import { useReducer, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { streamChat, confirmAction, cancelAction } from '../api/assistant.api';
import type {
  ChatMessage,
  SseEvent,
  AssistantCard,
  ConfirmSummary,
} from '../types/assistant.types';
import {
  localStorageGet,
  localStorageSet,
  localStorageRemove,
} from '@/lib/utils/localStorage';

const CONV_KEY = 'assistant_conv_id';
const makeId = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------------------
// State & reducer
// ---------------------------------------------------------------------------

interface State {
  messages: ChatMessage[];
  statusText: string;
  isStreaming: boolean;
  conversationId: string | undefined;
  pendingConfirmId: string | undefined; // actionId of the active confirm card
}

type Action =
  | { type: 'ADD_USER'; text: string }
  | { type: 'START_ASSISTANT'; id: string }
  | { type: 'APPEND_TEXT'; id: string; text: string }
  | { type: 'ATTACH_CARD'; id: string; card: AssistantCard }
  | { type: 'ATTACH_QUICK_REPLIES'; id: string; replies: string[] }
  | { type: 'ATTACH_CONFIRM'; id: string; confirm: ConfirmSummary }
  | { type: 'SET_STATUS'; text: string }
  | { type: 'SET_CONV_ID'; id: string }
  | { type: 'STREAM_DONE' }
  | { type: 'STREAM_ERROR'; msgId: string; text: string }
  | { type: 'CONFIRM_STATUS'; actionId: string; status: ChatMessage['confirmStatus']; bookingLink?: string; error?: string }
  | { type: 'CLEAR_QUICK_REPLIES' }
  | { type: 'RESET' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'ADD_USER':
      return {
        ...state,
        messages: [
          ...state.messages,
          { id: makeId(), role: 'user', text: action.text },
        ],
      };

    case 'START_ASSISTANT':
      return {
        ...state,
        isStreaming: true,
        statusText: '',
        messages: [
          ...state.messages,
          { id: action.id, role: 'assistant', text: '', isStreaming: true },
        ],
      };

    case 'APPEND_TEXT':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.id ? { ...m, text: m.text + action.text } : m
        ),
      };

    case 'ATTACH_CARD':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.id
            ? { ...m, cards: [...(m.cards ?? []), action.card] }
            : m
        ),
      };

    case 'ATTACH_QUICK_REPLIES':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.id ? { ...m, quickReplies: action.replies } : m
        ),
      };

    case 'ATTACH_CONFIRM':
      return {
        ...state,
        pendingConfirmId: action.confirm.actionId,
        messages: state.messages.map((m) =>
          m.id === action.id
            ? { ...m, confirm: action.confirm, confirmStatus: 'pending' }
            : m
        ),
      };

    case 'SET_STATUS':
      return { ...state, statusText: action.text };

    case 'SET_CONV_ID':
      return { ...state, conversationId: action.id };

    case 'STREAM_DONE':
      return {
        ...state,
        isStreaming: false,
        statusText: '',
        messages: state.messages.map((m) =>
          m.isStreaming ? { ...m, isStreaming: false } : m
        ),
      };

    case 'STREAM_ERROR':
      return {
        ...state,
        isStreaming: false,
        statusText: '',
        messages: state.messages.map((m) =>
          m.id === action.msgId
            ? { ...m, isStreaming: false, text: action.text || m.text }
            : m
        ),
      };

    case 'CONFIRM_STATUS':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.confirm?.actionId === action.actionId
            ? {
                ...m,
                confirmStatus: action.status,
                bookingLink: action.bookingLink ?? m.bookingLink,
                confirmError: action.error,
              }
            : m
        ),
      };

    case 'CLEAR_QUICK_REPLIES':
      // Remove quick replies from the last assistant message (user answered)
      return {
        ...state,
        messages: state.messages.map((m, i) =>
          i === state.messages.length - 1 && m.role === 'assistant'
            ? { ...m, quickReplies: undefined }
            : m
        ),
      };

    case 'RESET':
      return {
        messages: [],
        statusText: '',
        isStreaming: false,
        conversationId: undefined,
        pendingConfirmId: undefined,
      };

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAssistantChat() {
  const [state, dispatch] = useReducer(reducer, {
    messages: [],
    statusText: '',
    isStreaming: false,
    conversationId: localStorageGet(CONV_KEY) ?? undefined,
    pendingConfirmId: undefined,
  });

  const abortRef = useRef<AbortController | null>(null);
  const lastMessageRef = useRef<string>('');
  const queryClient = useQueryClient();

  // -------------------------------------------------------------------------
  // sendMessage
  // -------------------------------------------------------------------------
  const sendMessage = useCallback(
    async (text: string) => {
      if (state.isStreaming) return;

      lastMessageRef.current = text;
      dispatch({ type: 'ADD_USER', text });
      dispatch({ type: 'CLEAR_QUICK_REPLIES' });

      const assistantId = makeId();
      dispatch({ type: 'START_ASSISTANT', id: assistantId });

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        await streamChat({
          conversationId: state.conversationId,
          message: text,
          signal: ctrl.signal,
          onEvent: (event: SseEvent) => {
            switch (event.type) {
              case 'conversation':
                dispatch({ type: 'SET_CONV_ID', id: event.conversationId });
                localStorageSet(CONV_KEY, event.conversationId);
                break;
              case 'status':
                dispatch({ type: 'SET_STATUS', text: event.text });
                break;
              case 'text':
                dispatch({ type: 'APPEND_TEXT', id: assistantId, text: event.text });
                break;
              case 'card':
                dispatch({ type: 'ATTACH_CARD', id: assistantId, card: event.card });
                break;
              case 'quick_replies':
                dispatch({ type: 'ATTACH_QUICK_REPLIES', id: assistantId, replies: event.replies });
                break;
              case 'confirm':
                dispatch({ type: 'ATTACH_CONFIRM', id: assistantId, confirm: event.confirm });
                break;
              case 'done':
                if (event.invalidate?.length) {
                  event.invalidate.forEach((key) =>
                    queryClient.invalidateQueries({ queryKey: [key] })
                  );
                }
                break;
              case 'error':
                dispatch({
                  type: 'STREAM_ERROR',
                  msgId: assistantId,
                  text: event.message || 'Something went wrong. Please try again.',
                });
                return;
            }
          },
        });
        dispatch({ type: 'STREAM_DONE' });
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          dispatch({ type: 'STREAM_DONE' });
          return;
        }
        const msg =
          err instanceof Error && err.message === 'UNAUTHORIZED'
            ? 'Please log in to continue.'
            : 'Something went wrong. Please try again.';
        dispatch({ type: 'STREAM_ERROR', msgId: assistantId, text: msg });
      } finally {
        abortRef.current = null;
      }
    },
    [state.isStreaming, state.conversationId, queryClient]
  );

  // -------------------------------------------------------------------------
  // stop
  // -------------------------------------------------------------------------
  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // -------------------------------------------------------------------------
  // retry last message
  // -------------------------------------------------------------------------
  const retry = useCallback(() => {
    if (lastMessageRef.current) sendMessage(lastMessageRef.current);
  }, [sendMessage]);

  // -------------------------------------------------------------------------
  // confirm
  // -------------------------------------------------------------------------
  const confirm = useCallback(
    async (actionId: string) => {
      dispatch({ type: 'CONFIRM_STATUS', actionId, status: 'loading' });
      try {
        const result = (await confirmAction(actionId)) as Record<string, unknown> | null;
        const bookingId =
          (result as Record<string, unknown> | null)?.bookingId as string | undefined;
        const bookingLink = bookingId ? `/bookings/${bookingId}` : undefined;

        dispatch({ type: 'CONFIRM_STATUS', actionId, status: 'confirmed', bookingLink });

        queryClient.invalidateQueries({ queryKey: ['bookings'] });
        queryClient.invalidateQueries({ queryKey: ['custom-bookings'] });

        toast.success('Booking confirmed!', {
          description: bookingLink ? 'Your booking is ready.' : undefined,
          action: bookingLink
            ? { label: 'View booking', onClick: () => window.open(bookingLink, '_self') }
            : undefined,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        const isExpired = msg.includes('expired') || msg.includes('not found');
        dispatch({
          type: 'CONFIRM_STATUS',
          actionId,
          status: isExpired ? 'expired' : 'failed',
          error: isExpired ? undefined : 'Failed to confirm. Please try again.',
        });
      }
    },
    [queryClient]
  );

  // -------------------------------------------------------------------------
  // cancel
  // -------------------------------------------------------------------------
  const cancel = useCallback(
    async (actionId: string) => {
      dispatch({ type: 'CONFIRM_STATUS', actionId, status: 'cancelled' });
      try {
        await cancelAction(actionId);
        // Optionally send a follow-up message from the bot
        sendMessage('__cancel__' + actionId); // backend ignores this; we just show cancelled state
      } catch {
        // silent — card already marked cancelled
      }
    },
    [sendMessage]
  );

  // -------------------------------------------------------------------------
  // startNewChat
  // -------------------------------------------------------------------------
  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    localStorageRemove(CONV_KEY);
    dispatch({ type: 'RESET' });
  }, []);

  return {
    messages: state.messages,
    statusText: state.statusText,
    isStreaming: state.isStreaming,
    conversationId: state.conversationId,
    sendMessage,
    stop,
    retry,
    confirm,
    cancel,
    startNewChat,
  };
}
