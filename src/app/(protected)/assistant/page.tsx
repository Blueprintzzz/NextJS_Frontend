'use client';

import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Clock } from 'lucide-react';
import { ChatPanel } from '@/features/assistant';
import { getConversations } from '@/features/assistant/api/assistant.api';
import type { ConversationSummary } from '@/features/assistant/types/assistant.types';

function HistorySidebar() {
  const { data: conversations = [] } = useQuery<ConversationSummary[]>({
    queryKey: ['ai-conversations'],
    queryFn: getConversations,
    staleTime: 30_000,
  });

  if (!conversations.length) return null;

  return (
    <aside className="hidden lg:flex flex-col w-64 border-r border-gray-200 bg-white flex-shrink-0">
      <div className="px-4 py-3 border-b border-gray-200">
        <h2 className="text-sm font-semibold text-gray-700">Recent chats</h2>
      </div>
      <div className="flex-1 overflow-y-auto">
        {conversations.map((c) => (
          <div
            key={c.id}
            className="px-4 py-3 border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
          >
            <div className="flex items-start gap-2">
              <MessageCircle className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm text-gray-800 truncate">
                  {c.title ?? 'Conversation'}
                </p>
                <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3" />
                  {new Date(c.updatedAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

export default function AssistantPage() {
  return (
    <div className="flex h-full">
      <HistorySidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <ChatPanel className="flex-1 h-full" />
      </div>
    </div>
  );
}
