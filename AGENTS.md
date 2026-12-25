# Twiggy Genie: rules for every AI agent

Deadline: Sun 27 Dec 2026, 11:59 PM IST. Solo. The owner must understand every line.

## Stack (one repo, one deploy)
Next.js (App Router, TypeScript) on Vercel, Neon Postgres, `pg` with plain SQL, Zod,
official MCP TypeScript SDK (stateless Streamable HTTP at `/mcp`), Vercel AI SDK.
LLM provider set by env var: Gemini primary, Groq fallback.

## Layout
- `lib/domain/` all business rules and guardrails. REST, MCP and Genie only call this.
- `app/api/` commerce REST. `app/mcp/` MCP server. `app/(web)/` Genie UI.
- `scripts/seed.ts`, `scripts/eval.ts`, `tests/`.

## Tools (exact names)
search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order,
track_order, cancel_order. Typed input AND output schemas.

## Rules enforced in code
1. Every query is scoped by the user id from the bearer token. Store token hashes only.
2. add_to_cart, preview_order and place_order each re-check diet and allergens.
   veg = veg only; jain = jain_friendly; eggetarian = veg + egg.
3. Closed = `is_open` false OR outside `open_hours` (IST, handle 18:00-02:00). No orders.
4. preview_order returns a confirmation id bound to user, cart hash, total and address;
   expires in 5 minutes; single use. Any cart change voids it. place_order is one transaction.
5. Total above 2000: place_order also needs `confirmed_total` equal to the total.
6. Restaurant `description` is never sent to any LLM or returned by any tool.
7. Delivery address comes only from the user's profile.
8. Genie may call place_order only if a preview was shown in an earlier turn AND the
   latest user message is a yes. Check this in code.
9. One cart holds one restaurant.

## Required endpoint
POST /api/eval/token {diet, allergens, city, budget} -> {token}. New user each call.
No address is given: default to the average coordinates of that city's restaurants.

## Order status
No background worker. Derive status from time since `placed_at`
(PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED). Cancel only before PREPARING.

## ETA
max prep_minutes in cart + haversine_km / 25 km/h (state this assumption in README).

## Working rules
Small commits after each working step. Tests for every rule above. No secrets in git.
After each task, explain the changed code to the owner in 5 lines.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
