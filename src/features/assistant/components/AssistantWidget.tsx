'use client';

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  KeyboardEvent,
} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '@/store/hooks';
import { useAssistant } from '../hooks/useAssistant';
import type { AssistantCard, AssistantLink, ConfirmCard, ConfirmState } from '../types/assistant.types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isSafeUrl(url: string): boolean {
  return url.startsWith('/');
}

const HIDDEN_PATHS = ['/login', '/register', '/admin'];

function useIsHidden(): boolean {
  const pathname = usePathname();
  return HIDDEN_PATHS.some((p) => pathname.startsWith(p));
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-3 py-2 bg-white border border-gray-200 rounded-lg w-fit">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}

function GenericCard({ card }: { card: AssistantCard }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden text-sm w-full">
      {card.imageUrl && (
        <div className="relative h-28 bg-gray-100">
          <Image src={card.imageUrl} alt={card.title} fill className="object-cover" sizes="280px" />
        </div>
      )}
      <div className="p-3 space-y-1">
        <p className="font-semibold text-gray-900 line-clamp-1">{card.title}</p>
        {card.subtitle && <p className="text-gray-500 text-xs line-clamp-2">{card.subtitle}</p>}
        {card.price != null && (
          <p className="text-teal-700 font-semibold">
            {card.currency ?? 'USD'} {card.price.toLocaleString()}
          </p>
        )}
        {card.meta &&
          Object.entries(card.meta).map(([k, v]) => (
            <p key={k} className="text-xs text-gray-400">
              {k}: {v}
            </p>
          ))}
        {card.link && isSafeUrl(card.link) && (
          <Link
            href={card.link}
            className="inline-block mt-1 text-xs font-medium text-teal-600 hover:underline"
          >
            View →
          </Link>
        )}
      </div>
    </div>
  );
}

function ConfirmCardUI({
  confirm,
  confirmState,
  onConfirm,
  onCancel,
  loading,
}: {
  confirm: ConfirmCard;
  confirmState?: ConfirmState;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  const isDone = confirmState && confirmState.status !== 'pending';
  const isExpired = confirmState?.status === 'expired';

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm w-full space-y-2">
      <p className="font-semibold text-gray-900">{confirm.title}</p>
      <table className="w-full text-xs">
        <tbody>
          {confirm.rows.map((row) => (
            <tr key={row.label}>
              <td className="text-gray-500 pr-2 py-0.5">{row.label}</td>
              <td className="text-gray-800 font-medium">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {confirm.total && (
        <p className="text-sm font-bold text-gray-900 border-t border-amber-200 pt-2">
          Total: {confirm.total}
        </p>
      )}
      {isExpired ? (
        <p className="text-xs text-red-500 font-medium">Expired, please ask again.</p>
      ) : isDone ? (
        <p className="text-xs text-gray-500 italic">
          {confirmState.status === 'confirmed' ? 'Confirmed ✓' : 'Cancelled'}
          {confirmState.outcomeText ? ` — ${confirmState.outcomeText}` : ''}
        </p>
      ) : (
        <div className="flex gap-2 pt-1">
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors"
          >
            Confirm
          </button>
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-1.5 border border-gray-300 text-gray-600 text-xs font-semibold rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function LinksRow({ links }: { links: AssistantLink[] }) {
  const safe = links.filter((l) => isSafeUrl(l.url));
  if (!safe.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      {safe.map((l) => (
        <Link
          key={l.url}
          href={l.url}
          className="text-xs px-2.5 py-1 rounded-full border border-teal-300 text-teal-700 hover:bg-teal-50 transition-colors"
        >
          {l.label}
        </Link>
      ))}
    </div>
  );
}

function QuickReplies({
  replies,
  onSelect,
  disabled,
}: {
  replies: string[];
  onSelect: (v: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      {replies.map((r) => (
        <button
          key={r}
          onClick={() => onSelect(r)}
          disabled={disabled}
          className="text-xs px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 hover:bg-teal-100 disabled:opacity-50 transition-colors"
        >
          {r}
        </button>
      ))}
    </div>
  );
}

function ErrorBanner({
  error,
  onDismiss,
}: {
  error: string;
  onDismiss: () => void;
}) {
  const messages: Record<string, React.ReactNode> = {
    UNAUTHORIZED: (
      <>
        Please{' '}
        <Link href="/login" className="underline font-medium">
          log in
        </Link>{' '}
        to use this feature.
      </>
    ),
    RATE_LIMITED: 'Too many messages, please wait a moment.',
    TIMEOUT: (
      <>
        The assistant is taking too long. Try again or{' '}
        <Link href="/contact" className="underline font-medium">
          use the manual page
        </Link>
        .
      </>
    ),
    ABORTED: 'Request stopped.',
    SERVER_ERROR: (
      <>
        Something went wrong.{' '}
        <Link href="/contact" className="underline font-medium">
          Use the manual page
        </Link>{' '}
        if this continues.
      </>
    ),
  };

  return (
    <div className="mx-3 mb-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start justify-between gap-2">
      <span>{messages[error] ?? 'An error occurred.'}</span>
      <button onClick={onDismiss} className="text-red-400 hover:text-red-600 flex-shrink-0">
        ✕
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Starter prompts by role
// ---------------------------------------------------------------------------

type Role = 'guest' | 'TOURIST' | 'DRIVER' | 'ADMIN';

const STARTER_PROMPTS: Record<Role, string[]> = {
  guest: ['Show me tour packages', 'Contact support'],
  TOURIST: ['Plan a custom trip', 'My bookings', 'Check vehicle availability'],
  DRIVER: ['Show available requests', 'My offers'],
  ADMIN: [],
};

// ---------------------------------------------------------------------------
// Main widget
// ---------------------------------------------------------------------------

export function AssistantWidget() {
  const isHidden = useIsHidden();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const role = useAppSelector((s) => s.user.role) as Role | null;
  const isAuthenticated = useAppSelector((s) => s.user.isAuthenticated);
  const prevAuthRef = useRef(isAuthenticated);

  const {
    messages,
    loading,
    error: hookError,
    sendMessage,
    confirmAction,
    cancelAction,
    abort,
    newChat,
    resetConversation,
  } = useAssistant();

  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const error = hookError !== dismissedError ? hookError : null;

  // Clear dismissed state when a new error arrives
  useEffect(() => {
    if (hookError !== dismissedError) setDismissedError(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hookError]);

  // Reset conversation on auth change (login / logout)
  useEffect(() => {
    if (prevAuthRef.current !== isAuthenticated) {
      prevAuthRef.current = isAuthenticated;
      resetConversation();
    }
  }, [isAuthenticated, resetConversation]);

  // ADD_TO_CART clientAction handler
  useEffect(() => {
    function handleAddToCart(e: Event) {
      const payload = (e as CustomEvent<Record<string, unknown>>).detail;
      try {
        const raw = localStorage.getItem('gaman_cart');
        const cart: unknown[] = raw ? (JSON.parse(raw) as unknown[]) : [];
        cart.push(payload);
        localStorage.setItem('gaman_cart', JSON.stringify(cart));
        // Dispatch storage event so other tabs / cart components update
        window.dispatchEvent(new StorageEvent('storage', { key: 'gaman_cart' }));
      } catch {
        // ignore
      }
    }
    window.addEventListener('assistant:add_to_cart', handleAddToCart);
    return () => window.removeEventListener('assistant:add_to_cart', handleAddToCart);
  }, [queryClient]);

  // Auto-scroll
  useEffect(() => {
    if (isOpen) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isOpen]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 50);
  }, [isOpen]);

  // Escape closes
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    sendMessage(trimmed);
  }, [input, loading, sendMessage]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handleQuickReply = useCallback(
    (value: string) => {
      sendMessage(value);
    },
    [sendMessage]
  );

  const effectiveRole: Role = isAuthenticated && role ? (role as Role) : 'guest';
  const starterPrompts = STARTER_PROMPTS[effectiveRole] ?? [];
  const showStarters = messages.length === 0 && !loading;

  if (isHidden) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          role="dialog"
          aria-label="AI Assistant"
          className="mb-3 flex flex-col bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden
            w-[calc(100vw-3rem)] max-w-sm
            sm:w-80
            h-[calc(100vh-6rem)] max-h-[600px]
            sm:h-[520px]"
        >
          {/* Header */}
          <div className="bg-teal-600 text-white px-4 py-3 flex items-center justify-between flex-shrink-0">
            <span className="text-sm font-semibold">💬 AI Assistant</span>
            <div className="flex items-center gap-2">
              <button
                onClick={newChat}
                aria-label="New chat"
                className="text-xs text-white/70 hover:text-white border border-white/30 rounded px-2 py-0.5 transition-colors"
              >
                New chat
              </button>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close assistant"
                className="text-white/70 hover:text-white text-lg leading-none transition-colors"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Message list */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50">
            {showStarters && (
              <div className="space-y-2">
                <p className="text-gray-400 text-xs text-center">How can I help you today?</p>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {starterPrompts.map((p) => (
                    <button
                      key={p}
                      onClick={() => sendMessage(p)}
                      className="text-xs px-3 py-1.5 rounded-full bg-white border border-teal-200 text-teal-700 hover:bg-teal-50 transition-colors shadow-sm"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col gap-1 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-lg text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-teal-600 text-white'
                      : 'bg-white text-gray-800 border border-gray-200'
                  }`}
                >
                  {msg.content}
                </div>

                {/* Cards */}
                {msg.cards && msg.cards.length > 0 && (
                  <div className="w-full max-w-[85%] space-y-2">
                    {msg.cards.map((card) => (
                      <GenericCard key={card.id} card={card} />
                    ))}
                  </div>
                )}

                {/* Confirm card */}
                {msg.confirm && (
                  <div className="w-full max-w-[85%]">
                    <ConfirmCardUI
                      confirm={msg.confirm}
                      confirmState={msg.confirmState}
                      onConfirm={() => confirmAction(msg.confirm!.pendingId)}
                      onCancel={() => cancelAction(msg.confirm!.pendingId)}
                      loading={loading}
                    />
                  </div>
                )}

                {/* Quick replies */}
                {msg.quickReplies && msg.quickReplies.length > 0 && (
                  <QuickReplies
                    replies={msg.quickReplies}
                    onSelect={handleQuickReply}
                    disabled={loading}
                  />
                )}

                {/* Links */}
                {msg.links && msg.links.length > 0 && <LinksRow links={msg.links} />}

                {/* Manual page nudge for assistant messages */}
                {msg.role === 'assistant' && (
                  <p className="text-[10px] text-gray-400">
                    Prefer the form?{' '}
                    <Link href="/tours/customize" className="underline hover:text-gray-600">
                      Use the manual page
                    </Link>
                  </p>
                )}
              </div>
            ))}

            {loading && <TypingIndicator />}
            <div ref={bottomRef} />
          </div>

          {/* Error banner */}
          {error && (
            <ErrorBanner
              error={error}
              onDismiss={() => setDismissedError(error)}
            />
          )}

          {/* Footer */}
          <div className="flex-shrink-0 border-t border-gray-200 bg-white">
            <div className="p-2 flex gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message…"
                disabled={loading}
                aria-label="Message input"
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50"
              />
              {loading ? (
                <button
                  onClick={abort}
                  aria-label="Stop response"
                  className="px-3 py-2 rounded-lg text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                >
                  Stop
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="px-3 py-2 rounded-lg text-sm bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Send
                </button>
              )}
            </div>
            <p className="text-[10px] text-gray-400 text-center pb-2 px-3">
              AI can make mistakes. Check details before confirming.
            </p>
          </div>
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close assistant' : 'Open assistant'}
        className="w-14 h-14 rounded-full bg-teal-600 text-white shadow-lg flex items-center justify-center text-2xl hover:bg-teal-700 transition-colors"
      >
        {isOpen ? '✕' : '💬'}
      </button>
    </div>
  );
}
