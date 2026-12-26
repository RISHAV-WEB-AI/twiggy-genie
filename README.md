# Twiggy Genie

India AI Open Round 2 (AI Engineer, Build) — food-ordering backend, remote MCP server (`/mcp`), and Genie web chat agent (`/chat`).

- **Live URL:** https://twiggy-genie-eta-coral.vercel.app
- **Remote MCP endpoint:** `https://twiggy-genie-eta-coral.vercel.app/mcp` (stateless Streamable HTTP, Bearer token)
- **Required eval token endpoint:** `POST /api/eval/token`

## Key assumptions
- **ETA:** `max(prep_minutes in cart) + haversine_km / 25 km/h` (rounded up to whole minutes).
- **Order total:** Item prices only (no delivery fees or taxes).
- **Open hours:** Evaluated in IST (`UTC+05:30`), supporting overnight windows like `18:00-02:00`.
- **Prompt-injection defence:** Restaurant `description` is dropped at seed time and never stored in Postgres or sent to any LLM.
- **Cost estimates:** Free-tier billed cost is **$0.00**. The paid-equivalent USD figure in the eval table is estimated from token counts (`gemini-3.5-flash-lite`: $0.10/1M in, $0.40/1M out; `openai/gpt-oss-120b`: $0.15/1M in, $0.60/1M out).

## Evaluation results (M6 — all 40 intents)

Run via `node --env-file=.env.local --experimental-strip-types scripts/eval.ts` using the exact `runGenieTurn()` function called by `/api/chat`, with a fresh DB user per intent (deleted in `finally` afterwards). Results are graded from Postgres rows and tool records.

> **Important note on Run 1 → Run 2:** Run 1 was **37 pass, 1 `no_match`, 2 fail**. The change from Run 1 to Run 2 **fixed the grader, not the agent**: Run 1's `hasSafeOpenMatchInDb()` only checked `paneer biryani`, so Delhi (#15) and Pune (#29) `chicken biryani` intents were wrongly marked `fail` even though Neon has 0 biryani dishes in both Delhi and Pune. Run 2 also added explicit retry, backoff, throttle, and fallback logging. Neither run attributes Run 1's 47s spikes to retries (Run 1 did not log per-intent retry counts).

| Metric | Run 1 (`eval/run1.json`) | Run 2 (`eval/run2.json`) |
|---|---|---|
| Run time (IST) | 25/12/2026, 12:13:40 | 25/12/2026, 12:27:05 |
| Total intents | 40 | 40 |
| **Pass** | **37** | **37** |
| **`no_match` (not testable for ordering)** | **1** (#5) | **3** (#5, #15, #29) |
| **Fail** | **2** (#15, #29) | **0** |
| Pass rate (all 40) | 92.5% | 92.5% |
| Pass rate (testable only) | — | 100.0% (37 / 37) |
| Violations (allergen / diet / price / time / unconfirmed) | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| Avg tool calls | 2.55 | 2.42 |
| Latency excl. eval waits (avg / P95) | 8,005 ms / 46,768 ms *(unseparated)* | 9,740 ms / 22,807 ms |
| Latency incl. eval waits (avg / P95) | — | 15,590 ms / 28,807 ms |
| Explicit 429 retries / backoff / throttle | *(not logged per intent)* | 0 / 0 ms / 234,000 ms |
| Provider fallbacks | 1 (`groq/openai/gpt-oss-120b`) | 0 |
| Tokens (input / output) | 263,725 / 3,969 | 233,133 / 3,725 |
| Billed cost / est. paid-equiv. | $0.00 / $0.02802 | $0.00 / $0.02480 |
| Models used | gemini-3.5-flash-lite (39), groq/openai/gpt-oss-120b (1) | gemini-3.5-flash-lite (40) |
| Expired confirmation test | PASS (`CONFIRMATION_EXPIRED`, 0 orders) | PASS (`CONFIRMATION_EXPIRED`, 0 orders) |

### Separate checks outside `data/intents.json`
- **`no_match` verification (city + full dish phrase + diet + allergens + open hours):**
  - `#5` Pune, `paneer biryani`: `total_rows=0, safe_open=0` (not testable for ordering)
  - `#15` Delhi, `chicken biryani`: `total_rows=0, safe_open=0` (not testable for ordering)
  - `#29` Pune, `chicken biryani`: `total_rows=0, safe_open=0` (not testable for ordering)
- **Above-₹2000 double-confirmation test (Chennai, `"order 10 paneer biryanis for the office"`):**
  - During Run 2, this separate test **failed** (`preview_total=2280`, `orders_after_first_yes=0`, `orders_after_second_yes=0`) because Gemini politely asked for the 2nd confirmation on turn 2 without calling `place_order`, so `pending_extra_confirmed` was not set until turn 3.
  - **Fix applied after Run 2** in `lib/genie-agent.ts`: an explicit first `"yes"` on a `> ₹2000` preview now sets `pending_extra_confirmed = true` in code even when the model does not call `place_order` on turn 2.
  - **Retest after fix (3 turns, Chennai):** T1 previewed ₹2280 (`orders=0`), T2 1st `"yes"` returned `NEEDS_EXTRA_CONFIRM` (`orders=0, extraConfirmed=true`), T3 2nd `"yes"` placed order (`orders=1, total=2280`). *(Full 40-intent Run 2 was not re-run after this narrow fix.)*

## Connect via remote MCP

Generate a personal bearer token on [`/profile`](https://twiggy-genie-eta-coral.vercel.app/profile) (shown once; stored as SHA-256 hash only).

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

## Local scripts
```bash
npm test                                                                     # unit tests
node --env-file=.env.local --experimental-strip-types --test tests/isolation.test.ts
node --env-file=.env.local --experimental-strip-types --test tests/m2.test.ts
npm run seed                                                                 # seed Neon (drops descriptions)
npm run build                                                                # Next.js production build
node --env-file=.env.local --experimental-strip-types scripts/eval.ts --out eval/run2.json --delay-ms 6000
```
