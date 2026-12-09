You are working in my Next.js 14 App Router frontend (TFX_Frontend): Redux Toolkit (auth only), TanStack Query v5, Tailwind, Radix/shadcn, Sonner toasts. Features live in src/features/&lt;name&gt;/ with api/ hooks/ components/ types/ utils/ and an index.ts barrel; pages import only from the barrel. API calls go through src/lib/api (apiRequest, buildJsonHeaders, 401 retry logic).

GOAL
Add an AI travel assistant chat. The user types e.g. &quot;Book me a tour for 4 people, 4 days&quot;; the assistant asks follow-up questions one at a time (with tappable quick replies), shows options as cards, then shows a Confirm card. The booking is only created when the user clicks Confirm.

BACKEND CONTRACT (implemented already)
&lt;&lt;&lt; paste the endpoint + SSE event contract from the backend summary here &gt;&gt;&gt;
Summary: POST /ai/chat (SSE; events: conversation, status, text, quick_replies, card, confirm, error, done), POST /ai/actions/:id/confirm, POST /ai/actions/:id/cancel, GET /ai/conversations, GET /ai/conversations/:id.

STEP 0 - READ FIRST
Read src/lib/api/request.ts, config.ts, the (public) and (protected) layouts, the existing destination/package/vehicle/booking card components, and how Redux exposes accessToken. Reuse components and tokens; do not duplicate them.

IMPLEMENT src/features/assistant/
1. api/assistantApi.ts
   - streamChat({conversationId, message, signal, onEvent}): use fetch POST with Authorization: Bearer from Redux/localStorage and read response.body with a ReadableStream reader + TextDecoder, parsing SSE &quot;data:&quot; lines (EventSource cannot send auth headers). On 401, reuse the existing refresh/retry logic once.
   - confirmAction(id), cancelAction(id), getConversations(), getConversation(id).
2. types/assistant.types.ts: ChatMessage (user | assistant, text, cards[], quickReplies[], confirm?), SSE event union, ConfirmSummary, CardKind.
3. hooks/useAssistantChat.ts (useReducer, not Redux):
   - state: messages, status text, isStreaming, conversationId (persist in localStorage), pending confirm.
   - sendMessage(text), stop() via AbortController, retry last message, startNewChat().
   - append streamed &#39;text&#39; events to the current assistant message; attach &#39;card&#39;, &#39;quick_replies&#39;, &#39;confirm&#39; to it.
   - on confirm success: call confirmAction, append the assistant message, then queryClient.invalidateQueries for the keys returned in `invalidate` (bookings, custom bookings) and show a Sonner success toast with a &quot;View booking&quot; link.
4. Components:
   - AssistantWidget: floating button bottom-right, opens a panel (full-screen sheet on mobile). Mount it in both the (public) and (protected) layouts. Guests can browse; if a write is attempted while logged out, show a &quot;Please log in to continue&quot; card with a link to /login?callbackUrl=&lt;current page&gt;.
   - ChatPanel: header (title, New chat, close), scrollable message list with auto-scroll, input with send/stop button, &quot;AI can make mistakes. Check details before paying.&quot; note.
   - MessageBubble: user vs assistant styles, simple markdown (bold, lists), typing/status indicator showing the &#39;status&#39; text.
   - QuickReplies: chips under the latest assistant message; clicking sends that text as the user&#39;s reply; disappear once answered.
   - Cards (reuse existing design): DestinationCard, PackageCard, VehicleCard, OfferCard, BookingSummaryCard, ItineraryCard (day-by-day list). Each card may have a &quot;Choose this&quot; button that sends a message like &quot;I&#39;ll take the Van (ID ...)&quot;.
   - ConfirmCard: shows title, label/value lines, total + currency, and Confirm / Cancel buttons. Disable both after one click (prevent double submit), show loading state, show result state (confirmed / cancelled / failed with retry). Expired actions show &quot;This request expired, ask me again.&quot;
   - EmptyState with 3-4 starter prompts: &quot;Book me a tour for 4 people, 4 days&quot;, &quot;Plan 3 days of wildlife and beaches&quot;, &quot;I need a van with a driver for 6 people&quot;, &quot;What do I still owe on my booking?&quot;.
5. Optional route src/app/(protected)/assistant/page.tsx rendering ChatPanel full-page, plus history sidebar from GET /ai/conversations.
6. Export everything through src/features/assistant/index.ts.

UX RULES
- Mobile-first, keyboard Enter sends, Shift+Enter newline, focus returns to input after each reply.
- Friendly error bubble on &#39;error&#39; events or network failure with a Retry button; the rest of the app must never break if the AI is down.
- Never show raw JSON, tool names or IDs to the user.
- Accessibility: aria-live=&quot;polite&quot; on the message list, buttons labelled.

ACCEPTANCE
1. Type &quot;Book me a tour for 4 people, 4 days&quot;.
2. Bot asks start date (quick-reply chips like &quot;Next weekend&quot;, &quot;10 Dec&quot;), then interests, then vehicle, then lead passenger name/phone, one question at a time.
3. Bot shows up to 3 package/vehicle cards; I pick one.
4. A ConfirmCard appears with the full summary and total. Nothing is created yet.
5. Clicking Confirm creates the booking once (double click does nothing), shows a success message with a link, and the bookings list refreshes without a page reload.
6. Clicking Cancel leaves no booking and the bot offers to adjust the plan.

When finished, list files created/changed and anything in the backend contract you had to assume.

---

Let me read the existing codebase first.

---

Now let me read the existing card components and store slice to understand the patterns:

---

Now let me read the lib/api/index.ts and localStorage util to understand the full picture:

---

Now I have a complete picture. The codebase already has a skeleton assistant feature but it uses a simple JSON REST pattern instead of SSE streaming. I need to completely rewrite it to implement the full SSE streaming contract. Let me now build everything:

**Plan:**
1. Rewrite `types/assistant.types.ts` — SSE event union, ChatMessage with streaming fields, ConfirmSummary
2. Rewrite `api/assistant.api.ts` — SSE `streamChat`, `confirmAction`, `cancelAction`, `getConversations`, `getConversation`
3. Rewrite `hooks/useAssistantChat.ts` — useReducer-based, streaming, abort, retry, persist conversationId
4. Rewrite `components/AssistantWidget.tsx` — floating button + ChatPanel with all sub-components
5. Create `app/(protected)/assistant/page.tsx` — full-page with history sidebar
6. Update `index.ts` barrel

---

Now let me build the full AssistantWidget with all sub-components:

---

Now create the full-page assistant route with history sidebar:

---

Create the assistant page directory

---

shell

---

Now update the barrel and add the sidebar nav item:

---

Add AI Assistant nav group to the sidebar config

---

Now update the barrel to export everything correctly:

---

Now let's verify the build compiles cleanly:

---

Type-check the entire project to catch any errors

---

shell

---

The old `useAssistant.ts` file still exists and conflicts. I need to remove it (or rather, since I can't delete files, I'll overwrite it to re-export from the new hook):

---

Re-run type check after fixing the old hook file

---

shell

---

Clean. Let me do a final check to make sure all the files are in place:

---


All clean. Here's a summary of everything:

---

## Files created / changed

| File | Status | What changed |
|---|---|---|
| `src/features/assistant/types/assistant.types.ts` | **Rewritten** | Full SSE event union (`SseEvent`), `AssistantCard` with `kind`/`itinerary`, `ConfirmSummary` with `actionId`/`expiresAt`, `ChatMessage` with `confirmStatus`/`bookingLink`, `ConversationSummary` |
| `src/features/assistant/api/assistant.api.ts` | **Rewritten** | `streamChat` — fetch POST + ReadableStream + TextDecoder SSE parser with 401 baseToken retry; `confirmAction`, `cancelAction` via `apiRequest`; `getConversations`, `getConversation` |
| `src/features/assistant/hooks/useAssistantChat.ts` | **New** | `useReducer`-based state machine; `sendMessage` drives SSE stream; `stop` via AbortController; `retry` last message; `confirm`/`cancel` call REST endpoints, invalidate `['bookings']`/`['custom-bookings']`, fire Sonner toast with "View booking" link; `startNewChat` resets + clears localStorage |
| `src/features/assistant/hooks/useAssistant.ts` | **Replaced** | Thin re-export shim → `useAssistantChat` (prevents breaking any existing imports) |
| `src/features/assistant/components/AssistantWidget.tsx` | **Rewritten** | `AssistantWidget` (floating button + panel), `ChatPanel` (exported for full-page use), `MessageBubble` (markdown render), `ChatCard` (kind-aware: package/vehicle/destination/itinerary + "Choose this"), `ConfirmCard` (loading spinner, disabled after click, retry on fail, expired state, booking link), `QuickReplies` (disappear after answer), `EmptyState` (4 starter prompts, login nudge for guests) |
| `src/features/assistant/index.ts` | **Rewritten** | Exports `AssistantWidget`, `ChatPanel`, `useAssistantChat`, all API functions, all types |
| `src/app/(protected)/assistant/page.tsx` | **New** | Full-page chat with `HistorySidebar` (GET /ai/conversations, hidden on mobile) + `ChatPanel` |
| `src/features/sidebar/config/sidebarConfig.ts` | **Updated** | Added `assistantGroup` with "AI Travel Assistant" → `/assistant` using `Bot` icon |

---

## Backend contract assumptions

Since the contract was described in prose rather than a full spec, I assumed:

1. **SSE line format** — `data: <JSON>\n\n` (standard SSE). The `[DONE]` sentinel is handled but not required.
2. **`confirm` event** uses `actionId` (not `pendingId`) as the action identifier — used in `POST /ai/actions/:id/confirm`.
3. **`done` event** optionally carries `invalidate: string[]` — array of React Query key prefixes to invalidate (e.g. `["bookings", "custom-bookings"]`). If absent, no invalidation happens from the stream (the `confirmAction` call always invalidates bookings).
4. **`POST /ai/actions/:id/confirm`** returns `{ bookingId?: string }` — used to build the "View booking" link in the toast.
5. **`cancel` action** — after calling `POST /ai/actions/:id/cancel`, no follow-up SSE stream is expected; the bot's "adjust the plan" response would come from a subsequent user message.
6. **`card` event** — the card object matches `AssistantCard` with a `kind` discriminator field. If the backend sends a different shape (e.g. `type` instead of `kind`), the `kind` field will be `undefined` and the card falls back to generic rendering gracefully.
7. **Auth** — the SSE endpoint accepts `Authorization: Bearer <token>` in the request header (EventSource cannot do this, hence the manual fetch/ReadableStream approach).