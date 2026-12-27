import { NextResponse } from "next/server";
import { z } from "zod";
import { authUser, readJsonBody } from "../../../lib/api";
import { pool } from "../../../lib/db";
import * as s from "../../../lib/domain/service";
import { RECENT_HISTORY_LIMIT, getChatState, runGenieTurn, type StreamEvent } from "../../../lib/genie-agent";

const chatBodySchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

function dailyLimit() {
  const n = Number(process.env.CHAT_DAILY_LIMIT || 40);
  return Number.isFinite(n) && n > 0 ? n : 40;
}

export async function GET(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  const user = auth.user;

  const { rows } = await pool.query(
    "select id, role, content, tool_calls, created_at from (select id, role, content, tool_calls, created_at from chat_messages where user_id=$1 order by created_at desc limit 50) t order by created_at asc",
    [user.id]
  );
  const state = await getChatState(user.id);
  const cart = await s.viewCart(user);
  return NextResponse.json({
    messages: rows,
    state: {
      pending_total: state.pending_total,
      pending_needs_extra: state.pending_needs_extra,
      pending_extra_confirmed: state.pending_extra_confirmed,
      has_pending_preview: Boolean(state.pending_confirmation_id),
      max_total: state.max_total,
      max_eta: state.max_eta,
    },
    cart,
    profile: {
      city: user.city,
      diet: user.diet,
      allergens: user.allergens ?? [],
      budget: user.budget ?? 500,
      address: user.address,
    },
  });
}

export async function POST(req: Request) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  const user = auth.user;

  const body = await readJsonBody(req);
  if (!body.ok) return body.error;
  const parsed = chatBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const userMessage = parsed.data.message;

  const countRow = (
    await pool.query(
      "select count(*)::int as n from chat_messages where user_id=$1 and role='user' and created_at >= current_date",
      [user.id]
    )
  ).rows[0];
  if ((countRow?.n ?? 0) >= dailyLimit()) {
    return NextResponse.json({ error: "DAILY_LIMIT_REACHED", message: "Daily message limit reached. Please try again tomorrow." }, { status: 429 });
  }

  const histRows = (
    await pool.query(
      "select role, content from (select role, content, created_at from chat_messages where user_id=$1 order by created_at desc limit $2) t order by created_at asc",
      [user.id, RECENT_HISTORY_LIMIT]
    )
  ).rows as Array<{ role: "user" | "assistant"; content: string }>;
  const state = await getChatState(user.id);

  await pool.query("insert into chat_messages(user_id, role, content) values($1, 'user', $2)", [user.id, userMessage]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: StreamEvent) => {
        controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
      };
      try {
        const result = await runGenieTurn({ user, userMessage, history: histRows, state, onEvent: send });
        await pool.query(
          "insert into chat_messages(user_id, role, content, tool_calls) values($1, 'assistant', $2, $3)",
          [user.id, result.text, JSON.stringify(result.toolCalls)]
        );
        send({
          type: "done",
          provider: result.provider,
          model: result.model,
          cart: result.cart,
          state: { ...result.state, pending_confirmation_id: null },
          toolCalls: result.toolCalls,
        });
      } catch (err) {
        console.error("Chat error:", err);
        const fallbackMsg = "Something went wrong, please try again.";
        try {
          await pool.query(
            "insert into chat_messages(user_id, role, content, tool_calls) values($1, 'assistant', $2, $3)",
            [user.id, fallbackMsg, JSON.stringify([])]
          );
        } catch (dbErr) {
          console.error("Failed to save error message:", dbErr);
        }
        send({ type: "text", delta: fallbackMsg });
        send({ type: "error", message: fallbackMsg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache, no-transform" },
  });
}
