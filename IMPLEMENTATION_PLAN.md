# Twiggy Genie: implementation plan

Read with AGENTS.md (stack and rules). Coding agent: Antigravity with Gemini 4 Hydrogen.
Its quota is weekly and limited: one phase per conversation, small prompts, and do
accounts, keys and copy-paste fixes yourself.

## Architecture
Browser -> Genie chat (/api/chat) -> MCP client -> /mcp -> lib/domain -> Postgres
Claude Desktop / Cursor / Inspector --------------> /mcp
REST /api/* ------------------------------------------------> lib/domain

## Data model
- users(id, email unique, password_hash, created_at)
- profiles(user_id, address, lat, lng, city, diet, allergens[], budget)
- tokens(user_id, token_hash, created_at)
- restaurants(id, name, city, cuisine, lat, lng, rating, open_hours, is_open, price_band)
- dishes(id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens[], price, prep_minutes, rating)
- carts(user_id unique, restaurant_id, version)
- cart_items(user_id, dish_id, qty)
- confirmations(id, user_id, cart_hash, total, address, expires_at, used_at)
- orders(id, user_id, restaurant_id, total, address, placed_at, cancelled_at)
- order_items(order_id, dish_id, name, qty, price)
- chat_messages(id, user_id, content, created_at)

## Tools (input -> output)
| Tool | Input | Output |
|---|---|---|
| search_restaurants | cuisine?, veg_only?, max_price?, min_rating?, max_eta?, query?, max_spice?, min_spice? | restaurants[] with eta, open, matching dishes (max 5 each) |
| get_menu | restaurant_id | dishes[] with allowed, blocked_reason |
| add_to_cart | dish_id, qty (0 removes) | cart |
| view_cart | - | items[], total, eta |
| preview_order | - | confirmation_id, items[], total, address, eta, expires_at, needs_extra_confirm |
| place_order | confirmation_id, confirmed_total? | order_id, status |
| track_order | order_id | status, timeline |
| cancel_order | order_id | status |

Errors are typed: ALLERGEN, DIET, CLOSED, OTHER_RESTAURANT, CONFIRMATION_INVALID,
CONFIRMATION_EXPIRED, NEEDS_EXTRA_CONFIRM, NOT_FOUND.
City always comes from the profile. Total = item prices only, no fees (state in README).

## Agent behaviour
- Act when the request has a clear food, dish or restaurant.
- Ask one question when it has none ("something nice") or refers to nothing ("make it two" on an empty cart).
- A limit stated in chat (price, time) applies to that order; check it before preview.
- No match: say so and offer the nearest safe alternative.
- "Spicy" means spice_level >= 4.

## Phases (finish the check before moving on)
| Phase | Day | Build | Done when |
|---|---|---|---|
| 0 Setup | Thu 24 | repo, Next.js, Neon, env, empty deploy | live URL loads |
| 1 Data and auth | Thu 24 | schema, seed, signup, login, profile, eval token | 120 restaurants and 3000 dishes in DB; token works with curl |
| 2 Domain and REST | Fri 25 | search, ETA, cart, preview, place, track, cancel, tests | tests pass for allergen, diet, closed, expired and reused id, above 2000 |
| 3 MCP | Fri 25 | /mcp with 8 tools | full order placed from MCP Inspector on the live URL |
| 4 Genie | Sat 26 | chat, streaming, tool trace, cart panel, yes-gate | order, "make it two", swap, "yes" all work |
| 5 Evals | Sat 26 | scripts/eval.ts, fix failures | results table saved |
| 6 Ship | Sun 27 | README, ARCHITECTURE.md, retest, submit | submitted by 6 PM |

## Cut order if late
Bonus, then G3 tracking push, then G2 memory, then UI polish. Never cut M1-M6.
