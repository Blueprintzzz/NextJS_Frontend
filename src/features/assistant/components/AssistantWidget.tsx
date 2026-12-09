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
import { MessageCircle, X, Plus, Send, Square, RotateCcw, MapPin, Clock, Users, Star } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useAssistantChat } from '../hooks/useAssistantChat';
import type { AssistantCard, ChatMessage, ConfirmSummary } from '../types/assistant.types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HIDDEN_PATHS = ['/login', '/register'];

function isSafeUrl(url: string) {
  return url.startsWith('/') || url.startsWith('https://');
}

// Simple markdown: **bold**, *italic*, bullet lists
function renderMarkdown(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const isBullet = /^[-*]\s/.test(line);
    const content = line
      .replace(/^[-*]\s/, '')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
    return (
      <span key={i} className={isBullet ? 'block pl-3 before:content-["•"] before:mr-1.5' : 'block'}>
        <span dangerouslySetInnerHTML={{ __html: content }} />
      </span>
    );
  });
}

// ---------------------------------------------------------------------------
// TypingIndicator
// ---------------------------------------------------------------------------

function TypingIndicator({ statusText }: { statusText: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-2xl rounded-tl-sm w-fit max-w-[80%]">
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </span>
      {statusText && <span className="text-xs text-gray-400">{statusText}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ChatCard — generic card renderer
// ---------------------------------------------------------------------------

function ChatCard({
  card,
  onChoose,
  disabled,
}: {
  card: AssistantCard;
  onChoose: (card: AssistantCard) => void;
  disabled: boolean;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden text-sm shadow-sm">
      {card.imageUrl && (
        <div className="relative h-28 bg-gray-100">
          <Image
            src={card.imageUrl}
            alt={card.title}
            fill
            className="object-cover"
            sizes="260px"
          />
        </div>
      )}
      <div className="p-3 space-y-1.5">
        <p className="font-semibold text-gray-900 line-clamp-1">{card.title}</p>
        {card.subtitle && (
          <p className="text-gray-500 text-xs line-clamp-2">{card.subtitle}</p>
        )}

        {/* Kind-specific meta */}
        {card.kind === 'package' && card.meta && (
          <div className="flex flex-wrap gap-2 text-xs text-gray-400">
            {card.meta.duration && (
              <span className="flex items-center gap-0.5">
                <Clock className="w-3 h-3" /> {card.meta.duration}
              </span>
            )}
            {card.meta.capacity && (
              <span className="flex items-center gap-0.5">
                <Users className="w-3 h-3" /> Max {card.meta.capacity}
              </span>
            )}
            {card.meta.rating && (
              <span className="flex items-center gap-0.5">
                <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" /> {card.meta.rating}
              </span>
            )}
          </div>
        )}

        {card.kind === 'vehicle' && card.meta && (
          <div className="flex flex-wrap gap-2 text-xs text-gray-400">
            {card.meta.capacity && (
              <span className="flex items-center gap-0.5">
                <Users className="w-3 h-3" /> {card.meta.capacity} seats
              </span>
            )}
            {card.meta.type && <span>{card.meta.type}</span>}
          </div>
        )}

        {card.kind === 'destination' && card.meta?.location && (
          <span className="flex items-center gap-0.5 text-xs text-gray-400">
            <MapPin className="w-3 h-3" /> {card.meta.location}
          </span>
        )}

        {/* Itinerary */}
        {card.itinerary && card.itinerary.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-gray-100">
            {card.itinerary.map((day) => (
              <div key={day.day} className="text-xs">
                <span className="font-medium text-gray-700">Day {day.day}: {day.title}</span>
                {day.description && (
                  <p className="text-gray-400 line-clamp-1">{day.description}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {card.price != null && (
          <p className="text-teal-700 font-semibold text-sm">
            {card.currency ?? 'USD'} {card.price.toLocaleString()}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          {card.link && isSafeUrl(card.link) && (
            <Link
              href={card.link}
              className="text-xs text-teal-600 hover:underline"
              target={card.link.startsWith('http') ? '_blank' : undefined}
            >
              View →
            </Link>
          )}
          <button
            onClick={() => onChoose(card)}
            disabled={disabled}
            className="ml-auto text-xs px-3 py-1 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors"
          >
            Choose this
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ConfirmCard
// ---------------------------------------------------------------------------

function ConfirmCard({
  confirm,
  status,
  error,
  bookingLink,
  onConfirm,
  onCancel,
}: {
  confirm: ConfirmSummary;
  status: ChatMessage['confirmStatus'];
  error?: string;
  bookingLink?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const isExpired =
    status === 'expired' ||
    (confirm.expiresAt ? new Date(confirm.expiresAt) < new Date() : false);
  const isDone = status === 'confirmed' || status === 'cancelled' || status === 'expired';
  const isLoading = status === 'loading';

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm w-full space-y-2">
      <p className="font-semibold text-gray-900">{confirm.title}</p>
      <table className="w-full text-xs">
        <tbody>
          {confirm.rows.map((row) => (
            <tr key={row.label}>
              <td className="text-gray-500 pr-2 py-0.5 align-top">{row.label}</td>
              <td className="text-gray-800 font-medium">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {confirm.total && (
        <p className="text-sm font-bold text-gray-900 border-t border-amber-200 pt-2">
          Total: {confirm.total} {confirm.currency ?? ''}
        </p>
      )}

      {isExpired ? (
        <p className="text-xs text-red-500 font-medium">
          This request expired, ask me again.
        </p>
      ) : status === 'confirmed' ? (
        <div className="space-y-1">
          <p className="text-xs text-teal-700 font-medium">✓ Booking confirmed!</p>
          {bookingLink && (
            <Link href={bookingLink} className="text-xs text-teal-600 underline">
              View booking →
            </Link>
          )}
        </div>
      ) : status === 'cancelled' ? (
        <p className="text-xs text-gray-500 italic">Cancelled — no booking was created.</p>
      ) : status === 'failed' ? (
        <div className="space-y-1">
          <p className="text-xs text-red-500">{error ?? 'Failed to confirm.'}</p>
          <button
            onClick={onConfirm}
            className="text-xs text-teal-600 underline"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="flex gap-2 pt-1">
          <button
            onClick={onConfirm}
            disabled={isDone || isLoading}
            aria-label="Confirm booking"
            className="flex-1 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-1"
          >
            {isLoading ? (
              <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              'Confirm'
            )}
          </button>
          <button
            onClick={onCancel}
            disabled={isDone || isLoading}
            aria-label="Cancel booking"
            className="flex-1 py-1.5 border border-gray-300 text-gray-600 text-xs font-semibold rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// QuickReplies
// ---------------------------------------------------------------------------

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
    <div className="flex flex-wrap gap-1.5 mt-1" role="group" aria-label="Quick reply options">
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

// ---------------------------------------------------------------------------
// MessageBubble
// ---------------------------------------------------------------------------

function MessageBubble({
  msg,
  isLatestAssistant,
  isStreaming,
  onChooseCard,
  onConfirm,
  onCancel,
  onQuickReply,
  disabled,
}: {
  msg: ChatMessage;
  isLatestAssistant: boolean;
  isStreaming: boolean;
  onChooseCard: (card: AssistantCard) => void;
  onConfirm: (actionId: string) => void;
  onCancel: (actionId: string) => void;
  onQuickReply: (text: string) => void;
  disabled: boolean;
}) {
  const isUser = msg.role === 'user';

  return (
    <div className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
      {msg.text && (
        <div
          className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
            isUser
              ? 'bg-teal-600 text-white rounded-tr-sm'
              : 'bg-white text-gray-800 border border-gray-200 rounded-tl-sm'
          }`}
        >
          {isUser ? msg.text : renderMarkdown(msg.text)}
        </div>
      )}

      {/* Cards */}
      {msg.cards && msg.cards.length > 0 && (
        <div className="w-full max-w-[90%] space-y-2">
          {msg.cards.map((card) => (
            <ChatCard
              key={card.id}
              card={card}
              onChoose={onChooseCard}
              disabled={disabled}
            />
          ))}
        </div>
      )}

      {/* Confirm card */}
      {msg.confirm && (
        <div className="w-full max-w-[90%]">
          <ConfirmCard
            confirm={msg.confirm}
            status={msg.confirmStatus ?? 'pending'}
            error={msg.confirmError}
            bookingLink={msg.bookingLink}
            onConfirm={() => onConfirm(msg.confirm!.actionId)}
            onCancel={() => onCancel(msg.confirm!.actionId)}
          />
        </div>
      )}

      {/* Quick replies — only on latest assistant message */}
      {isLatestAssistant && msg.quickReplies && msg.quickReplies.length > 0 && (
        <QuickReplies
          replies={msg.quickReplies}
          onSelect={onQuickReply}
          disabled={disabled}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------

const STARTER_PROMPTS = [
  'Book me a tour for 4 people, 4 days',
  'Plan 3 days of wildlife and beaches',
  'I need a van with a driver for 6 people',
  'What do I still owe on my booking?',
];

function EmptyState({
  onSelect,
  isAuthenticated,
  pathname,
}: {
  onSelect: (p: string) => void;
  isAuthenticated: boolean;
  pathname: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 px-4 py-8">
      <div className="text-4xl">✈️</div>
      <p className="text-sm text-gray-500 text-center">
        Hi! I&apos;m your AI travel assistant. How can I help?
      </p>
      <div className="flex flex-col gap-2 w-full">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => {
              if (!isAuthenticated) {
                onSelect(`Please log in to continue. [Login](/login?callbackUrl=${encodeURIComponent(pathname)})`);
                return;
              }
              onSelect(p);
            }}
            className="text-xs px-3 py-2 rounded-xl bg-white border border-teal-200 text-teal-700 hover:bg-teal-50 transition-colors text-left shadow-sm"
          >
            {p}
          </button>
        ))}
      </div>
      {!isAuthenticated && (
        <p className="text-xs text-gray-400 text-center">
          <Link href="/login" className="text-teal-600 underline">Log in</Link> to book tours and manage trips.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ChatPanel
// ---------------------------------------------------------------------------

export function ChatPanel({
  onClose,
  className = '',
}: {
  onClose?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const isAuthenticated = useAppSelector((s) => s.user.isAuthenticated);
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    messages,
    statusText,
    isStreaming,
    sendMessage,
    stop,
    retry,
    confirm,
    cancel,
    startNewChat,
  } = useAssistantChat();

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  // Focus input on mount
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    if (!isAuthenticated) {
      sendMessage(trimmed); // backend will return auth error gracefully
      return;
    }
    sendMessage(trimmed);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [input, isStreaming, isAuthenticated, sendMessage]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handleChooseCard = useCallback(
    (card: AssistantCard) => {
      sendMessage(`I'll take the ${card.title} (ID ${card.id})`);
      setTimeout(() => inputRef.current?.focus(), 0);
    },
    [sendMessage]
  );

  const handleQuickReply = useCallback(
    (text: string) => {
      sendMessage(text);
      setTimeout(() => inputRef.current?.focus(), 0);
    },
    [sendMessage]
  );

  // Find index of last assistant message for quick replies
  const lastAssistantIdx = messages.reduceRight(
    (found, m, i) => (found === -1 && m.role === 'assistant' ? i : found),
    -1
  );

  // Check if last message is an error (no text from streaming, or error text)
  const lastMsg = messages[messages.length - 1];
  const showRetry =
    !isStreaming &&
    lastMsg?.role === 'assistant' &&
    (lastMsg.text.includes('went wrong') || lastMsg.text.includes('try again'));

  return (
    <div className={`flex flex-col bg-white ${className}`}>
      {/* Header */}
      <div className="bg-teal-600 text-white px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4" />
          <span className="text-sm font-semibold">AI Travel Assistant</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={startNewChat}
            aria-label="New chat"
            className="flex items-center gap-1 text-xs text-white/70 hover:text-white border border-white/30 rounded px-2 py-0.5 transition-colors"
          >
            <Plus className="w-3 h-3" /> New
          </button>
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close assistant"
              className="text-white/70 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Message list */}
      <div
        className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50"
        aria-live="polite"
        aria-label="Chat messages"
      >
        {messages.length === 0 && !isStreaming ? (
          <EmptyState
            onSelect={handleQuickReply}
            isAuthenticated={isAuthenticated}
            pathname={pathname}
          />
        ) : (
          messages.map((msg, i) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              isLatestAssistant={i === lastAssistantIdx}
              isStreaming={isStreaming}
              onChooseCard={handleChooseCard}
              onConfirm={confirm}
              onCancel={cancel}
              onQuickReply={handleQuickReply}
              disabled={isStreaming}
            />
          ))
        )}

        {isStreaming && <TypingIndicator statusText={statusText} />}

        {showRetry && (
          <button
            onClick={retry}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RotateCcw className="w-3 h-3" /> Retry
          </button>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 border-t border-gray-200 bg-white">
        <div className="p-2 flex gap-2 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message…"
            disabled={isStreaming}
            aria-label="Message input"
            rows={1}
            className="flex-1 border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50 resize-none max-h-24 overflow-y-auto"
            style={{ minHeight: '38px' }}
          />
          {isStreaming ? (
            <button
              onClick={stop}
              aria-label="Stop response"
              className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors flex-shrink-0"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!input.trim()}
              aria-label="Send message"
              className="p-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="text-[10px] text-gray-400 text-center pb-2 px-3">
          AI can make mistakes. Check details before paying.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AssistantWidget — floating button + panel
// ---------------------------------------------------------------------------

export function AssistantWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const isHidden = HIDDEN_PATHS.some((p) => pathname.startsWith(p));
  if (isHidden) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          role="dialog"
          aria-label="AI Travel Assistant"
          aria-modal="true"
          className="mb-3 flex flex-col rounded-2xl shadow-2xl border border-gray-200 overflow-hidden
            w-[calc(100vw-3rem)] max-w-sm
            h-[calc(100vh-6rem)] max-h-[600px]
            sm:w-[360px] sm:h-[540px]"
        >
          <ChatPanel
            onClose={() => setIsOpen(false)}
            className="h-full"
          />
        </div>
      )}

      <button
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={isOpen}
        className="w-14 h-14 rounded-full bg-teal-600 text-white shadow-lg flex items-center justify-center hover:bg-teal-700 transition-colors"
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>
    </div>
  );
}
