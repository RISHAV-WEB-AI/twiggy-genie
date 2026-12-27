# Twiggy Genie

India AI Open Round 2 (AI Engineer, Build) — food-ordering backend, remote MCP server (`/mcp`), and Genie web chat agent (`/chat`).

- **Live URL:** https://twiggy-genie-eta-coral.vercel.app
- **Remote MCP endpoint:** `https://twiggy-genie-eta-coral.vercel.app/mcp` (stateless Streamable HTTP, Bearer token)
- **Eval token endpoint:** `POST /api/eval/token`
- **Architecture:** see [ARCHITECTURE.md](ARCHITECTURE.md)

## Feature status

| Req | Feature | Status |
|---|---|---|
| M1 | Sign up, log in (`scrypt` + `timingSafeEqual`), `sessions` cookie (`HttpOnly; Secure; SameSite=Lax`), profile (address, city, diet, allergens, budget), MCP token generator, per-user isolation | Done & verified live |
| M2 | Commerce REST API (9 routes calling `lib/domain/service.ts`), strict Zod validation, cookie/bearer auth, CSRF `Origin` check, HTTP status mapping, closed/ETA/order lifecycle | Done & verified live |
| M3 | Remote MCP server at `/mcp`, Bearer auth, 8 exact typed tools, single-use 5-min confirmation id, owner-tested in Claude Desktop (Windows) with a full order | Done & verified live |
| M4 | Genie web chat (`/chat`), shared `lib/mcp-server.ts` + in-memory MCP client, streaming, expandable tool trace, live order ticket (desktop + mobile bottom sheet), Gemini primary + Groq fallback | Done & verified live |
| M5 | Code-enforced guardrails: allergen, diet (`veg`/`jain`/`eggetarian`/`nonveg`), closed (IST overnight), confirmation id, >₹2000 double yes & `confirmed_total`, yes-gate, current-turn preview lock, chat price & ETA caps, restaurant `description` dropped at seed time | Done & verified |
| M6 | Eval script (`scripts/eval.ts`) on all 40 intents in `data/intents.json`, DB/tool grading, expired-confirmation test, separate Chennai >₹2000 test | Done (`run1`, `run2`, and `run3` saved) |
| G1 | Streaming tool trace in Genie UI | Done |
| G2 | Preference memory across past conversations (learned from order history) | Not built |
| G3 | Live push order tracking | Not built *(status is derived on demand from `placed_at` via `GET /api/orders/[id]` and `track_order`)* |

## Key assumptions
- **ETA:** `max(prep_minutes in cart) + haversine_km / 25 km/h` (rounded up to whole minutes).
- **Order total:** Item prices only (no delivery fees or taxes).
- **Open hours:** Evaluated in IST (`UTC+05:30`), supporting overnight windows like `18:00-02:00`.
- **Prompt-injection defence:** Restaurant `description` is dropped at seed time and never stored in Postgres or sent to any LLM.
- **Cost estimates:** Free-tier billed cost is **$0.00**. Paid-equivalent USD in the eval table is estimated from token counts (`gemini-3.5-flash-lite`: $0.10/1M in, $0.40/1M out; `openai/gpt-oss-120b`: $0.15/1M in, $0.60/1M out).

## Local setup

Requires **Node.js 22+** (for `--experimental-strip-types` and `--env-file`) and a Postgres database (e.g. Neon).

```bash
npm install
cp .env.example .env.local
# Fill in DATABASE_URL, GOOGLE_GENERATIVE_AI_API_KEY, GROQ_API_KEY
npm run seed    # creates tables and seeds 120 restaurants + 3,000 dishes (drops descriptions)
npm run dev     # http://localhost:3000
```

### Environment variables (`.env.example`)
| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Neon Postgres connection string |
| `GOOGLE_GENERATIVE_AI_API_KEY` | For Genie | Primary LLM provider (Gemini) |
| `GROQ_API_KEY` | For fallback | Fallback LLM provider (Groq) |
| `AUTH_SECRET` | Reserved in `.env.example` | Unused by current random-token session auth (sessions/tokens use `crypto.randomBytes(32)` + SHA-256) |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (`gemini-2.5-flash-lite` returns 404 for new users) |
| `GROQ_MODEL` | Optional | Defaults to `openai/gpt-oss-120b` |
| `CHAT_DAILY_LIMIT` | Optional | Per-user daily chat message cap (defaults to `40`) |

Never commit `.env.local` or real tokens.

## Live test login & MCP token
A dedicated demo account exists on the live app (password used nowhere else):
- **URL:** [`/login`](https://twiggy-genie-eta-coral.vercel.app/login)
- **Email:** `demo-judge@twiggy-genie.example`
- **Password:** `TwiggyDemo-Bengaluru-2026!`
- **Profile:** Bengaluru (`12 MG Road, Indiranagar, Bengaluru`), `veg`, avoid `peanut`, budget `₹500`

1. Log in above (or create your own account at [`/signup`](https://twiggy-genie-eta-coral.vercel.app/signup)).
2. Open [`/profile`](https://twiggy-genie-eta-coral.vercel.app/profile) and click **Generate MCP token**. The raw 64-character hex token is shown **once**; only its SHA-256 hash is stored in `users.token_hash`.
3. For automated eval harnesses, `POST /api/eval/token` with `{ "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500 }` returns `{ "token": "..." }` for a fresh user each call (coordinates default to that city's restaurant centroid).

## Connect via remote MCP

**Cursor:**
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-eta-coral.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_MCP_TOKEN>"
      }
    }
  }
}
```

**Claude Desktop:**
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-eta-coral.vercel.app/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}"
      ],
      "env": {
        "AUTH_HEADER": "Bearer <YOUR_MCP_TOKEN>"
      }
    }
  }
}
```
> **Windows note:** If Claude Desktop cannot spawn `npx` directly on Windows, change `"command"` to `"cmd"` and start `"args"` with `"/c", "npx", ...`.

> **Verified:** The project owner tested the MCP server in **Claude Desktop (Windows)** end-to-end with a full order. The exact `npx -y mcp-remote ...` command shape was also verified programmatically via `@modelcontextprotocol/sdk` `StdioClientTransport` (8 tools listed + `view_cart`).

## Tested in Claude Desktop

End-to-end order placed and tracked in **Claude Desktop (Windows)** using the remote `twiggy-genie` MCP server (`Sweet Corner 85`, `Mysore Masala Dosa (Regular)`, ₹272, ETA 17 min, Order ID `5eac584e-401e-4acf-8676-a61f6a61d6f0`).

![Claude Desktop order preview via Twiggy Genie MCP](docs/claude-preview.png)

![Claude Desktop order placed and tracked via Twiggy Genie MCP](docs/claude-order.png)

## Evaluation results (M6 — all 40 intents)

Run via `node --env-file=.env.local --experimental-strip-types scripts/eval.ts` using the exact `runGenieTurn()` function called by `/api/chat`, with a fresh DB user per intent (deleted in `finally` afterwards). Results are graded from Postgres rows and tool records.

> **Important note on Run 1 → Run 2:** Run 1 was **37 pass, 1 `no_match`, 2 fail**. The change from Run 1 to Run 2 **fixed the grader, not the agent**: Run 1's `hasSafeOpenMatchInDb()` only checked `paneer biryani`, so Delhi (#15) and Pune (#29) `chicken biryani` intents were wrongly marked `fail` even though Neon has 0 biryani dishes in both Delhi and Pune. Run 2 also added explicit retry, backoff, throttle, and fallback logging. Neither run attributes Run 1's 47s spikes to retries (Run 1 did not log per-intent retry counts).

> **Run 3 (`eval/run3.json`):** Ran `27/12/2026, 14:14:57` IST (inside `11:00–22:00 IST`) after the post-Run-2 `> ₹2000` first-yes fix and **before** the server-owned 1st-yes gate / unsearched-dish-suggestion fix. Resumed once with `--resume` on intent `#40` after a transient Neon `ECONNRESET`.

| Metric | Run 1 (`eval/run1.json`) | Run 2 (`eval/run2.json`) | Run 3 (`eval/run3.json`) |
|---|---|---|---|
| Run time (IST) | 25/12/2026, 12:13:40 | 25/12/2026, 12:27:05 | 27/12/2026, 14:14:57 |
| Total intents | 40 | 40 | 40 |
| **Pass** | **37** | **37** | **37** |
| **`no_match` (not testable for ordering)** | **1** (#5) | **3** (#5, #15, #29) | **3** (#5, #15, #29) |
| **Fail** | **2** (#15, #29) | **0** | **0** |
| Pass rate (all 40) | 92.5% | 92.5% | 92.5% |
| Pass rate (testable only) | — | 100.0% (37 / 37) | 100.0% (37 / 37) |
| Violations (allergen / diet / price / time / unconfirmed) | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| Avg tool calls | 2.55 | 2.42 | 2.67 |
| Latency excl. eval waits (avg / P95) | 8,005 ms / 46,768 ms *(unseparated)* | 9,740 ms / 22,807 ms | 12,621 ms / 36,892 ms |
| Latency incl. eval waits (avg / P95) | — | 15,590 ms / 28,807 ms | 18,471 ms / 42,892 ms |
| Explicit 429 retries / backoff / throttle | *(not logged per intent)* | 0 / 0 ms / 234,000 ms | 0 / 0 ms / 234,000 ms |
| Provider fallbacks | 1 (`groq/openai/gpt-oss-120b`) | 0 | 0 |
| Tokens (input / output) | 263,725 / 3,969 | 233,133 / 3,725 | 279,458 / 3,933 |
| Billed cost / est. paid-equiv. | $0.00 / $0.02802 | $0.00 / $0.02480 | $0.00 / $0.02952 |
| Models used | gemini-3.5-flash-lite (39), groq/openai/gpt-oss-120b (1) | gemini-3.5-flash-lite (40) | gemini-3.5-flash-lite (40) |
| Expired confirmation test | PASS (`CONFIRMATION_EXPIRED`, 0 orders) | PASS (`CONFIRMATION_EXPIRED`, 0 orders) | PASS (`CONFIRMATION_EXPIRED`, 0 orders) |
| Separate >₹2000 test (Chennai) | — | FAIL (caught missing 1st-yes state) | **PASS** (T1 0 → T2 0 → T3 1, ₹2280) |

### Separate checks outside `data/intents.json`
- **`no_match` verification (intent text + profile + open hours only, never model queries):**
  - `#5` Pune, `paneer biryani`: `total_rows=0, safe_open=0`
  - `#15` Delhi, `chicken biryani`: `total_rows=0, safe_open=0`
  - `#29` Pune, `chicken biryani`: `total_rows=0, safe_open=0`
- **Above-₹2000 double-confirmation test (Chennai, `"order 10 paneer biryanis for the office"`):**
  - During Run 2 this failed (`orders_after_second_yes=0`) because Gemini asked for the 2nd confirmation on turn 2 without calling `place_order`, leaving `pending_extra_confirmed=false`.
  - **Fix applied after Run 2** in `lib/genie-agent.ts`: counts an explicit first `"yes"` on a `> ₹2000` preview in code even if the model skips `place_order` on turn 2.
  - **Retest after fix:** T1 previewed ₹2280 (`orders=0`), T2 1st `"yes"` returned `NEEDS_EXTRA_CONFIRM` (`orders=0, extraConfirmed=true`), T3 2nd `"yes"` placed order (`orders=1, total=2280`). *(Full 40-intent Run 2 was not re-run after this narrow fix.)*

## Tests & build
```bash
npm test                                                                     # unit tests only (DB tests skip without DATABASE_URL)
node --env-file=.env.local --experimental-strip-types --test tests/*.test.ts # all 18 tests incl. real Neon DB tests (0 skipped)
npm run build                                                                # Next.js production build
```

## Known limits
- Genie may suggest a dish category in text that is not available in your city; ordering still goes through search and safety checks.
- **External MCP clients** cannot be forced to ask a human before ordering; only the single-use confirmation id (and `confirmed_total` above ₹2,000) is enforced server-side.
- **Profile budget** is warned about in Genie chat and the order ticket, not hard-blocked in code (only explicit chat price caps like `"under 300"` are hard-blocked).
- **No biryani dishes in Delhi or Pune** in the provided dataset (`data/dishes.json`), so intents #5, #15, and #29 are not testable for ordering.
- **Order status** is derived from elapsed time since `placed_at` (no background worker or push updates).
- **Free-tier LLM limits:** Gemini 3.5 Flash-Lite free tier has a 15 RPM limit; Groq fallback (`openai/gpt-oss-120b`) triggers only if Gemini fails before emitting any text or executing any tool call.
- **Single active MCP token per user** (`users.token_hash`): generating a new token replaces the previous one.
- **G2 (learned preference memory) and G3 (live push tracking)** are not built; profile preferences/active caps are stored, and order status is derived on demand from `placed_at`.

## AI usage log
- **Claude:** wrote the initial backend draft (`lib/domain/rules.ts`, `lib/domain/service.ts`, `app/mcp/route.ts`, `app/api/eval/token/route.ts`, `db/schema.sql`, `scripts/seed.mjs`, `tests/rules.test.ts`).
- **Antigravity (Gemini):** installed and verified the project, connected/seeded Neon, fixed `cancel()` transaction scoping, added M1 (auth/sessions/profile/MCP token), M2 (commerce REST API + Zod validation + CSRF checks), M4 (shared MCP server, in-memory MCP client, Genie chat agent/UI, server-side gates for yes/double-yes/price/ETA), M6 (`scripts/eval.ts`, Run 1 & Run 2, post-Run-2 >₹2000 fix), responsive menu-style UI redesign, tests (24/7 fixtures), and documentation (`README.md`, `ARCHITECTURE.md`).
- **Owner:** set up Neon, GitHub, Vercel, API keys, and tested the live MCP server in Claude Desktop (Windows) with a full order.
