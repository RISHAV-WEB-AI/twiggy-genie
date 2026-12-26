# Twiggy Genie Architecture

One Next.js (App Router, TypeScript) repository deployed to Vercel, backed by Neon Postgres. Every business rule and guardrail lives once in `lib/domain/` and is enforced in server code.

## System diagram

```mermaid
flowchart LR
  Browser["Browser (Home / Auth / Profile / Genie Chat)"]
  MCPClients["External MCP Clients (Claude Desktop, Cursor, Inspector)"]
  RestAPI["Commerce REST API (/api/*)"]
  ChatAPI["Genie Chat API (/api/chat)"]
  McpHTTP["Remote MCP Endpoint (/mcp)"]
  McpMem["In-Memory MCP Client (InMemoryTransport)"]
  McpSrv["Shared MCP Server (lib/mcp-server.ts)"]
  Gate["Server-Side Chat Gate (lib/genie-gate.ts)"]
  Domain["Domain Rules & Service (lib/domain/)"]
  DB["Neon Postgres (pg, plain SQL)"]
  LLMs["Gemini 3.5 Flash-Lite (primary) / Groq gpt-oss-120b (fallback)"]

  Browser --> ChatAPI
  Browser --> RestAPI
  ChatAPI --> LLMs
  ChatAPI --> Gate
  ChatAPI --> McpMem
  McpMem --> McpSrv
  MCPClients --> McpHTTP
  McpHTTP --> McpSrv
  McpSrv --> Domain
  RestAPI --> Domain
  Domain --> DB
  ChatAPI --> DB
```

## Data model (`db/schema.sql`)

- **`restaurants`**: `id` (PK), `name`, `city`, `cuisine`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` — **no `description` column** (dropped at seed time).
- **`dishes`**: `id` (PK), `restaurant_id` (FK), `name`, `veg_type`, `jain_friendly`, `spice_level`, `allergens[]`, `price`, `prep_minutes`, `rating`.
- **`users`**: `id` (UUID PK), `email` (unique), `password_hash` (`scrypt` salt:hash), `token_hash` (unique SHA-256 of MCP bearer token), `address`, `lat`, `lng`, `city`, `diet`, `allergens[]`, `budget`.
- **`sessions`**: `token_hash` (PK, SHA-256 of web cookie), `user_id` (FK on delete cascade), `expires_at`, `created_at`. Kept strictly separate from `users.token_hash`.
- **`cart_items`**: `(user_id, dish_id)` PK, `qty` (`> 0`).
- **`confirmations`**: `id` (UUID PK), `user_id` (FK), `cart_hash`, `total`, `expires_at` (epoch ms, 5 min), `used_at` (single use).
- **`orders`**: `id` (UUID PK), `user_id` (FK), `restaurant_id`, `items` (jsonb snapshot), `total`, `address`, `placed_at`, `cancelled_at`.
- **`chat_messages`**: `id` (UUID PK), `user_id` (FK on delete cascade), `role`, `content`, `tool_calls` (jsonb), `created_at`.
- **`chat_state`**: `user_id` (PK FK on delete cascade), `pending_confirmation_id`, `pending_total`, `pending_needs_extra`, `pending_extra_confirmed`, `pending_shown_at`, `max_total`, `max_eta`, `updated_at`.

## Code-enforced guardrails

| Guardrail | Where enforced | Mechanism |
|---|---|---|
| Per-user isolation | `lib/db.ts`, `lib/auth.ts`, `lib/domain/service.ts` | Every query scopes by `user.id` derived from bearer token hash or valid `sessions` row. Row-level `FOR UPDATE` lock per user in transactions. |
| Auth & session separation | `lib/password.ts`, `lib/auth.ts`, `lib/api.ts` | Passwords hashed with `scryptSync` (16-byte salt, 64-byte key), checked with `timingSafeEqual`. Web cookie (`HttpOnly; Secure; SameSite=Lax`) cannot be used as an MCP bearer token. Cookie-authenticated mutations require matching `Origin` (`403 CSRF_FORBIDDEN`). |
| Diet & allergens | `lib/domain/rules.ts`, `lib/domain/service.ts` | `blockedReason()` re-checked on `add_to_cart`, `preview_order`, and `place_order`. `veg` = veg only; `jain` = veg + `jain_friendly`; `eggetarian` = veg + egg. |
| Opening hours (IST) | `lib/domain/rules.ts`, `lib/domain/service.ts` | `isOpen()` rejects `is_open=false` or outside `open_hours` in IST (`UTC+05:30`), handling overnight ranges like `18:00-02:00`. |
| Single-restaurant cart | `lib/domain/service.ts` | `addToCart()` rejects mixing restaurants with `OTHER_RESTAURANT`. |
| Confirmation id & >₹2000 | `lib/domain/rules.ts`, `lib/domain/service.ts` | `preview()` binds SHA-256 `cartHash(lines, address)`, `total`, `userId`, 5-min expiry, and `used_at=null`. `place()` checks inside one transaction and requires `confirmed_total === total` when `total > 2000`. |
| Chat yes-gate & double-yes | `lib/genie-gate.ts`, `lib/genie-agent.ts` | `place_order` in Genie requires a preview from an **earlier** turn (current-turn preview lock `PREVIEW_JUST_CREATED`) + `userSaidYes()`. Above ₹2,000 requires two explicit yes turns; server supplies `confirmation_id` and `confirmed_total` (never the model). |
| Chat price & ETA caps | `lib/domain/rules.ts`, `lib/genie-gate.ts`, `lib/genie-agent.ts` | `extractMaxTotal()` ignores time/quantity units; `extractMaxEta()` requires explicit time units. Server clamps `search_restaurants` `max_eta` and blocks `preview_order`/`place_order` with `OVER_CHAT_LIMIT` or `OVER_CHAT_ETA`. Cleared after ordering or New chat. |
| Prompt-injection defence | `scripts/seed.mjs`, `db/schema.sql` | Restaurant `description` is dropped at seed time and never stored or passed to any LLM. |
| Safe rendering & redirects | `app/chat/ChatClient.tsx`, `app/components/safeNext.ts` | Chat renders only React nodes (`strong`, `code`, text — no `dangerouslySetInnerHTML`). Login/signup `?next=` accepts only single-slash internal paths; `/chat?q=` is capped at 500 chars. |
| Quota & fallback safety | `lib/genie-agent.ts`, `app/api/chat/route.ts` | Recent history capped at 12 messages; daily cap default 40 user messages/day. Groq fallback runs **only** if Gemini fails before emitting any text or executing any tool call, so mutations never run twice. |

## Key trade-offs

1. **Single `users` table (with profile + MCP `token_hash`) vs normalized `profiles`/`tokens`:** Simpler queries and fewer joins for a solo build; trade-off is one active MCP token per user.
2. **`orders.items` JSONB snapshot vs `order_items` table:** Preserves historical dish names/prices in one insert with no extra joins; harder to run relational analytics across ordered dishes.
3. **Derived order status vs background worker:** Zero queue/cron infrastructure on serverless Vercel; trade-off is no real-time push or kitchen-side transitions.
4. **Stateless Streamable HTTP `/mcp` + in-memory client for `/chat`:** Works cleanly on serverless Vercel without sticky sessions, and Genie uses the exact same 8 MCP tool definitions with zero HTTP self-call latency.
5. **NDJSON streaming in `/api/chat`:** Gives exact control over Gemini → Groq fallback before side effects and delivers live tool traces + cart state in one stream.
6. **City-centre coordinates for user lat/lng:** Simplifies signup and eval profiles without geocoding APIs; real street-level distance would be more accurate.
