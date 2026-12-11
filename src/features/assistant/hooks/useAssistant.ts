'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { sendAssistantMessage } from '../api/assistant.api';
import type { ChatMessage, AssistantRequest, ConfirmState } from '../types/assistant.types';

const SESSION_KEY = 'assistant_conv_id';

function makeId() {
  return Math.random().toString(36).slice(2);
}

function safeSessionGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function safeSessionSet(key: string, val: string) {
  if (typeof window === 'undefined') return;
  try { sessionStorage.setItem(key, val); } catch { /* ignore */ }
}
function safeSessionRemove(key: string) {
  if (typeof window === 'undefined') return;
  try { sessionStorage.removeItem(key); } catch { /* ignore */ }
}

export function useAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const convIdRef = useRef<string | undefined>(safeSessionGet(SESSION_KEY) ?? undefined);
  const abortRef = useRef<AbortController | null>(null);
  const queryClient = useQueryClient();

  // Reset conversationId on auth change (login/logout)
  useEffect(() => {
    const stored = safeSessionGet(SESSION_KEY);
    convIdRef.current = stored ?? undefined;
  }, []);

  const appendMessage = useCallback((msg: ChatMessage) => {
    setMessages((prev) => [...prev, msg]);
  }, []);

  const updateLastAssistantConfirmState = useCallback(
    (pendingId: string, state: ConfirmState) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.confirm?.pendingId === pendingId ? { ...m, confirmState: state } : m
        )
      );
    },
    []
  );

  const send = useCallback(
    async (req: Omit<AssistantRequest, 'conversationId'>) => {
      if (loading) return;
      setError(null);
      setLoading(true);

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const timeoutId = setTimeout(() => ctrl.abort('timeout'), 45_000);

      const fullReq: AssistantRequest = { ...req, conversationId: convIdRef.current };

      try {
        const data = await sendAssistantMessage(fullReq, ctrl.signal);

        convIdRef.current = data.conversationId;
        safeSessionSet(SESSION_KEY, data.conversationId);

        const assistantMsg: ChatMessage = {
          id: makeId(),
          role: 'assistant',
          content: data.reply,
          cards: data.cards,
          confirm: data.confirm,
          quickReplies: data.quickReplies,
          links: data.links,
        };
        appendMessage(assistantMsg);

        // Handle clientActions
        if (data.clientActions) {
          for (const action of data.clientActions) {
            if (action.type === 'ADD_TO_CART') {
              // Dispatch custom event — cart handler in AssistantWidget listens
              window.dispatchEvent(
                new CustomEvent('assistant:add_to_cart', { detail: action.payload })
              );
            }
          }
        }

        // Invalidate related React Query caches after write actions
        if (data.done) {
          queryClient.invalidateQueries({ queryKey: ['bookings'] });
          queryClient.invalidateQueries({ queryKey: ['custom-bookings'] });
          queryClient.invalidateQueries({ queryKey: ['offers'] });
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          if (err.message === 'UNAUTHORIZED' || (err as Error & { status?: number }).status === 401) {
            setError('UNAUTHORIZED');
          } else if (err.message === 'RATE_LIMITED') {
            setError('RATE_LIMITED');
          } else if (err.name === 'AbortError') {
            const reason = (err as Error & { cause?: string }).cause;
            setError(reason === 'timeout' ? 'TIMEOUT' : 'ABORTED');
          } else {
            setError('SERVER_ERROR');
          }
        } else {
          setError('SERVER_ERROR');
        }
      } finally {
        clearTimeout(timeoutId);
        abortRef.current = null;
        setLoading(false);
      }
    },
    [loading, appendMessage, queryClient]
  );

  const sendMessage = useCallback(
    (message: string) => {
      const userMsg: ChatMessage = { id: makeId(), role: 'user', content: message };
      appendMessage(userMsg);
      send({ message });
    },
    [send, appendMessage]
  );

  const sendAction = useCallback(
    (action: AssistantRequest['action'], pendingId?: string) => {
      if (pendingId) {
        updateLastAssistantConfirmState(pendingId, { status: action?.type === 'confirm' ? 'confirmed' : 'cancelled' });
      }
      send({ action });
    },
    [send, updateLastAssistantConfirmState]
  );

  const confirmAction = useCallback(
    async (pendingId: string) => {
      if (loading) return;
      updateLastAssistantConfirmState(pendingId, { status: 'confirmed' });
      setLoading(true);
      setError(null);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const timeoutId = setTimeout(() => ctrl.abort('timeout'), 45_000);
      try {
        const data = await sendAssistantMessage(
          { conversationId: convIdRef.current, action: { type: 'confirm', pendingId } },
          ctrl.signal
        );
        convIdRef.current = data.conversationId;
        safeSessionSet(SESSION_KEY, data.conversationId);
        updateLastAssistantConfirmState(pendingId, {
          status: 'confirmed',
          outcomeText: data.reply,
        });
        const assistantMsg: ChatMessage = {
          id: makeId(),
          role: 'assistant',
          content: data.reply,
          cards: data.cards,
          quickReplies: data.quickReplies,
          links: data.links,
        };
        appendMessage(assistantMsg);
        if (data.done) {
          queryClient.invalidateQueries({ queryKey: ['bookings'] });
          queryClient.invalidateQueries({ queryKey: ['custom-bookings'] });
          queryClient.invalidateQueries({ queryKey: ['offers'] });
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          const isExpired =
            err.message.includes('expired') || err.message.includes('not found');
          updateLastAssistantConfirmState(pendingId, {
            status: isExpired ? 'expired' : 'pending',
            outcomeText: isExpired ? 'Expired, please ask again.' : undefined,
          });
          if (err.message === 'UNAUTHORIZED') setError('UNAUTHORIZED');
          else setError('SERVER_ERROR');
        }
      } finally {
        clearTimeout(timeoutId);
        abortRef.current = null;
        setLoading(false);
      }
    },
    [loading, updateLastAssistantConfirmState, appendMessage, queryClient]
  );

  const cancelAction = useCallback(
    async (pendingId: string) => {
      if (loading) return;
      updateLastAssistantConfirmState(pendingId, { status: 'cancelled' });
      setLoading(true);
      setError(null);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const timeoutId = setTimeout(() => ctrl.abort('timeout'), 45_000);
      try {
        const data = await sendAssistantMessage(
          { conversationId: convIdRef.current, action: { type: 'cancel', pendingId } },
          ctrl.signal
        );
        convIdRef.current = data.conversationId;
        safeSessionSet(SESSION_KEY, data.conversationId);
        appendMessage({ id: makeId(), role: 'assistant', content: data.reply });
      } catch {
        // silent — card already marked cancelled
      } finally {
        clearTimeout(timeoutId);
        abortRef.current = null;
        setLoading(false);
      }
    },
    [loading, updateLastAssistantConfirmState, appendMessage]
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setLoading(false);
    convIdRef.current = undefined;
    safeSessionRemove(SESSION_KEY);
  }, []);

  const resetConversation = useCallback(() => {
    convIdRef.current = undefined;
    safeSessionRemove(SESSION_KEY);
  }, []);

  return {
    messages,
    loading,
    error,
    sendMessage,
    sendAction,
    confirmAction,
    cancelAction,
    abort,
    newChat,
    resetConversation,
  };
}
