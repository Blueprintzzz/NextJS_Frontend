import { API_URL } from '@/lib/api/config';
import { getAuthToken } from '@/lib/api/storeContext';
import type { AssistantRequest, AssistantResponse } from '../types/assistant.types';

export async function sendAssistantMessage(
  req: AssistantRequest,
  signal: AbortSignal
): Promise<AssistantResponse> {
  const token = getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/api/ai/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(req),
    signal,
  });

  if (res.status === 401) {
    const err = new Error('UNAUTHORIZED');
    (err as Error & { status: number }).status = 401;
    throw err;
  }
  if (res.status === 429) {
    const err = new Error('RATE_LIMITED');
    (err as Error & { status: number }).status = 429;
    throw err;
  }
  if (!res.ok) {
    throw new Error('SERVER_ERROR');
  }

  return res.json() as Promise<AssistantResponse>;
}
