# Handoff: read this first

Project: Twiggy Genie (India AI Open Round 2). Due Sun 27 Dec 2026, 11:59 PM IST.
Live URL: https://twiggy-genie-eta-coral.vercel.app (MCP: https://twiggy-genie-eta-coral.vercel.app/mcp)
Note: https://twiggy-genie.vercel.app belongs to a different app; do not use it.
Full spec: IMPLEMENTATION_PLAN.md. Rules: AGENTS.md. Dataset: data/.

## What has to be built
| Req | Meaning |
|---|---|
| M1 | Sign up, log in, profile (address, diet, allergens, budget), per-user isolation |
| M2 | Commerce REST API: search filters, ETA, menus, carts, order lifecycle, closed rules |
| M3 | Remote MCP server at /mcp, bearer token, 8 typed tools, confirmation id required |
| M4 | Genie web chat on the same MCP tools: multi-turn, one clarifying question, preview, wait for yes |
| M5 | Guardrails in code: allergen, diet, ask again above 2000, ignore injected text |
| M6 | Eval script on 25+ intents: success, violations, tool calls, latency, cost |
| G1-G3 | G1 streaming trace done; G2 preference memory and G3 live push tracking **not built** |

## Written so far (submission-ready: items 1-7 + UI redesign + eval Run 1/2/3 complete; G2 & G3 not built)
| File | Contents |
|---|---|
| lib/domain/rules.ts, tests/ | diet, allergen, hours, ETA, confirmation, yes-check |
| lib/domain/service.ts | search, menu, cart, preview, place, track, cancel |
| app/mcp/route.ts | 8 MCP tools, stateless HTTP, bearer auth |
| app/api/eval/token/route.ts | test token endpoint |
| lib/password.ts, lib/auth.ts | scrypt hashing, sessions, cookies, city centre, DTOs |
| app/api/auth/*, app/api/profile/* | signup, login, logout, profile GET/PUT, MCP token rotation |
| app/signup, app/login, app/profile | web auth and profile pages |
| lib/api.ts, lib/validation.ts | cookie/bearer auth, CSRF Origin check, error status map, strict Zod parsers |
| app/api/restaurants, app/api/cart, app/api/orders | 9 commerce REST endpoints calling `lib/domain/service.ts` |
| lib/mcp-server.ts, lib/mcp-client.ts | shared MCP server builder + in-memory linked MCP client |
| lib/genie-gate.ts, lib/genie-agent.ts | server-side yes-gate, >2000 double-confirm, chat price cap, Gemini->Groq safe fallback |
| app/api/chat/*, app/chat/* | streaming Genie chat API, reset endpoint, live cart + tool trace UI |
| db/schema.sql, scripts/seed.mjs | tables and seeding (descriptions not stored) |

## Still to build, in order
1. [DONE] Deps installed; app/layout.tsx, app/page.tsx, tsconfig.json, .env.local added.
   `npm test` (4/4 pass), `npm run seed` (120 restaurants, 3000 dishes, no `description` col), and `npm run build` (pass) verified.
   Neon: org `org-crimson-glade-53560757`, project `steep-haze-06634003`, branch `br-billowing-smoke-bi2cl966` (`production`, PG 18, `aws-ap-southeast-1`).
2. [DONE] Verified live at `https://twiggy-genie-eta-coral.vercel.app` with `@modelcontextprotocol/inspector --cli`:
   `GET /` (200), unauth `/mcp` (401), `POST /api/eval/token` (200), all 8 MCP tools,
   full order (`preview_order` -> `place_order` -> `track_order` -> `cancel_order` -> `track_order`),
   plus guardrails: allergen (`ALLERGEN`, local), invalid/reused id (`CONFIRMATION_INVALID`/`EMPTY_CART`, local),
   jain non-jain dish (`DIET`, live), `D0001 x 6 = 2058` (`needs_extra_confirm: true`, `NEEDS_EXTRA_CONFIRM` without/wrong total, `PLACED` with `confirmed_total: 2058`, live),
   closed restaurant `R026`/`D0629` (`CLOSED`, live).
3. [DONE] M1 verified live at `https://twiggy-genie-eta-coral.vercel.app`:
   `/signup`, `/login`, `/profile`, logout, `sessions` table applied to Neon (separate from `users.token_hash`),
   `scrypt` + `timingSafeEqual` (`lib/password.ts`), `HttpOnly; Secure; SameSite=Lax` cookie (`lib/auth.ts`),
   trim+lowercase emails on signup/login, MCP token generator (`POST /api/profile/token`),
   unit test (`tests/auth.test.ts`), real-DB isolation test (`tests/isolation.test.ts`, pass 1 / skipped 0),
   `/api/eval/token` and `/mcp` unchanged and verified working live.
4. [DONE] M2 verified live at `https://twiggy-genie-eta-coral.vercel.app`:
   9 REST routes calling `lib/domain/service.ts` (`min_price` + `listOrders` added),
   strict Zod query/body validation (`400` on `max_price=abc` / bad JSON),
   cookie or bearer auth with `Origin` CSRF check (`403 CSRF_FORBIDDEN`),
   HTTP error mapping (`400/401/403/404/409`), 24/7 fixture test (`tests/m2.test.ts`, pass 4 / skipped 0),
   `/api/eval/token` and `/mcp` unchanged and verified working live.
5. [DONE] M4 verified live at `https://twiggy-genie-eta-coral.vercel.app/chat`:
   shared `lib/mcp-server.ts` + in-memory MCP client, Vercel AI SDK v7 streaming, tool trace, live cart panel,
   Confirm order button, Gemini `gemini-3.5-flash-lite` primary + Groq `openai/gpt-oss-120b` fallback (only before any text/tool call),
   server-side `chat_messages`/`chat_state` (applied to Neon), `extractMaxTotal` (ignores time/qty), current-turn preview lock,
   double-yes >2000 with server-set `confirmed_total`, recent history cap (12) + daily quota (40/user/day).
   Verified: 16/16 unit tests, Gemini nullable schema check, intents 1/4/5/6/11, live multi-turn swap -> yes -> PLACED -> cancel, `/mcp` (8 tools),
   safe Markdown renderer (no raw HTML) + plain text, over-cap restore/alternatives options, yes blocked over price/ETA cap (`OVER_CHAT_LIMIT`/`OVER_CHAT_ETA`),
   `chat_state.max_eta` applied to Neon and clamped into `search_restaurants`, and current cart `dish_id`s injected every turn (fixed hallucinated `dish_132_0` `NOT_FOUND` on 'keep 1').
6. [DONE] M6 complete: `scripts/eval.ts` (all 40 intents, DB/tool grading, expired confirmation test, separate Chennai >2000 test,
   throttle/backoff/fallback logging, per-intent cleanup verified `eval_users_left=0`).
   Saved `eval/run1.json` (37 pass, 1 `no_match`, 2 fail) and `eval/run2.json` (37 pass, 3 `no_match`, 0 fail, 0 violations; grader fixed, not agent).
   Post-Run-2 fix in `lib/genie-agent.ts` counts 1st explicit yes on >2000 preview even if model skips `place_order`; Chennai retest passed (T1 0 -> T2 0 -> T3 1, ₹2280).
   Results table added to `README.md`.
UI redesign: [DONE] Classic restaurant-menu responsive theme (light + dark, Libre Caslon Text + Source Sans 3 via next/font),
   shared header/footer/button/input/card/copy components, Home with 3 example links + MCP URL + safety notes,
   Signup/Login with show-password toggle + safe internal `?next=` preservation (500-char `?q=` cap),
   Profile sections, Chat desktop ticket + mobile non-overlapping bottom sheet with diet/allergens + expandable plain-label tool calls.
   Verified live at 360px/768px/1440px (no overflow), fonts loaded, full chat order placed (`333d72a5-5764-47ec-903a-c89f2888fcc2`), zero backend changes.
7. [PARTIAL - FEATURES FROZEN] All 18 tests run (24/7 fixture added to `tests/isolation.test.ts`; 0 skipped), secret scan clean (working tree + full git history),
   live endpoints verified, `README.md` finished (incl. Windows `cmd /c npx` note & Claude Desktop owner test note), `ARCHITECTURE.md` written.
   [DONE] `eval/run3.json` completed at `27/12/2026, 14:14:57` IST (37 pass, 3 `no_match`, 0 fail, 0 violations, expired test PASS, Chennai >₹2000 PASS; resumed once on #40 after transient `ECONNRESET`).
   Live Bengaluru test login added to `README.md` (`demo-judge@twiggy-genie.example`). `G2` and `G3` marked **Not built**.

## Known bugs & gaps to fix or decide on
- FIXED: `lib/domain/service.ts` `cancel()` now reads via `orderView(c, u, id)` on the transaction client `c`, sharing `orderStatus()` in `lib/domain/rules.ts` with `track()`. Unit test added (`npm test`: 5/5 pass).
- Checked in items 2 & 5: `zod@^4.6.7` + `@modelcontextprotocol/sdk@^1.32.3` + `next@^16.5.3` work at runtime; `gemini-3.5-flash-lite` accepts nullable `["string","null"]` schemas.
- Model note: `gemini-2.5-flash-lite` returns `404` for new users (use `gemini-3.5-flash-lite`). Groq account has `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `allam-2-7b` (no Llama).
- Note: `db/schema.sql` uses a single `users` table and `orders.items` jsonb (simpler than `IMPLEMENTATION_PLAN.md`).
- Note: `tsconfig.json` has `allowImportingTsExtensions: true` so `tests/rules.test.ts` works with both `next build` and `node --experimental-strip-types`.
- Note: `tsconfig.json` currently has `strict: false` (generated by Next.js); tighten later if desired.
- MCP clients other than Genie cannot be forced to ask a human; only the id is enforced.
- Profile budget is stored but not enforced; Genie should warn when a total exceeds it.
- A cart can be previewed only while the restaurant is open (IST).
- Intent 6 names "Spice House 7", which does not exist: ask the user.
- Intents 10,17,20,24,31,34,38 have no exact match: offer an alternative.

## First prompt
"Read HANDOFF.md, AGENTS.md and IMPLEMENTATION_PLAN.md. Do item 1 of Still to build only.
Explain each fix."
