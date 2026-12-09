import { API_URL } from '@/lib/api/config';
import { getAuthToken, updateActiveToken } from '@/lib/api/storeContext';
import { localStorageGetJSON } from '@/lib/utils/localStorage';
import { apiRequest } from '@/lib/api/request';
import type { SseEvent, ConversationSummary } from '../types/assistant.types';

interface RawUserData {
  baseToken?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// SSE streaming chat
// ---------------------------------------------------------------------------

export async function streamChat({
  conversationId,
  message,
  signal,
  onEvent,
}: {
  conversationId?: string;
  message: string;
  signal: AbortSignal;
  onEvent: (event: SseEvent) => void;
}): Promise<void> {
  await doStreamChat({ conversationId, message, signal, onEvent, retry: true });
}

async function doStreamChat({
  conversationId,
  message,
  signal,
  onEvent,
  retry,
}: {
  conversationId?: string;
  message: string;
  signal: AbortSignal;
  onEvent: (event: SseEvent) => void;
  retry: boolean;
}): Promise<void> {
  const token = getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/ai/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ conversationId, message }),
    signal,
  });

  if ((res.status === 401 || res.status === 403) && retry) {
    const text = await res.clone().text();
    if (text.includes('Invalid or expired token') || text.includes('Unauthorized')) {
      const userData = localStorageGetJSON<RawUserData>('user') ?? {};
      const baseToken = userData.baseToken;
      const current = getAuthToken();
      if (baseToken && baseToken !== current) {
        updateActiveToken(baseToken);
        return doStreamChat({ conversationId, message, signal, onEvent, retry: false });
      }
    }
    throw new Error('UNAUTHORIZED');
  }

  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  if (!res.body) throw new Error('NO_BODY');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const raw = trimmed.slice(5).trim();
      if (!raw || raw === '[DONE]') continue;
      try {
        const event = JSON.parse(raw) as SseEvent;
        onEvent(event);
      } catch {
        // malformed line — skip
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Action endpoints
// ---------------------------------------------------------------------------

export async function confirmAction(id: string): Promise<unknown> {
  return apiRequest(`/ai/actions/${id}/confirm`, { method: 'POST' });
}

export async function cancelAction(id: string): Promise<unknown> {
  return apiRequest(`/ai/actions/${id}/cancel`, { method: 'POST' });
}

// ---------------------------------------------------------------------------
// Conversation history
// ---------------------------------------------------------------------------

export async function getConversations(): Promise<ConversationSummary[]> {
  try {
    const raw = await apiRequest('/ai/conversations');
    return Array.isArray(raw) ? (raw as ConversationSummary[]) : [];
  } catch {
    return [];
  }
}

export async function getConversation(id: string): Promise<unknown> {
  return apiRequest(`/ai/conversations/${id}`);
}
