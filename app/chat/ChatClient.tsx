"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

type ToolTrace = { name: string; args?: unknown; ok: boolean; summary: string };
type Msg = { id?: string; role: "user" | "assistant"; content: string; tool_calls?: ToolTrace[] };
type Cart = { restaurant: string | null; items: Array<{ dish_id: string; name: string; qty: number; price: number }>; total: number; eta: number | null };
type PendingState = { pending_total: number | null; pending_needs_extra: boolean; pending_extra_confirmed: boolean; has_pending_preview: boolean; max_total: number | null; max_eta: number | null };
type ProfileSummary = { city: string; diet: string; allergens: string[]; budget: number; address: string };

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Checked menu",
  add_to_cart: "Updated cart",
  view_cart: "Checked cart",
  preview_order: "Prepared order preview",
  place_order: "Placed order",
  track_order: "Checked order status",
  cancel_order: "Cancelled order",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

// Safe inline formatter — React nodes only, never raw HTML
function renderSafeText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function TicketBody({
  cart,
  profile,
  pending,
  busy,
  confirmLabel,
  onConfirm,
  meta,
}: {
  cart: Cart;
  profile: ProfileSummary;
  pending: PendingState;
  busy: boolean;
  confirmLabel: string;
  onConfirm: () => void;
  meta: string;
}) {
  const overBudget = cart.total > profile.budget;
  const overCap = pending.max_total !== null && cart.total > pending.max_total;
  const overEta = pending.max_eta !== null && cart.eta !== null && cart.eta > pending.max_eta;

  return (
    <div>
      {cart.items.length === 0 ? (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.9375rem" }}>
          Your order ticket is empty. Ask Genie for a dish to get started.
        </p>
      ) : (
        <>
          <p style={{ margin: "0 0 10px", fontWeight: 700, fontFamily: "var(--font-heading)", fontSize: "1.02rem" }}>
            {cart.restaurant}
          </p>
          <ul className="tg-ticket-list">
            {cart.items.map((it) => (
              <li key={it.dish_id} className="tg-ticket-row">
                <span>{it.qty}&times; {it.name}</span>
                <span>₹{it.price * it.qty}</span>
              </li>
            ))}
          </ul>
          <div className="tg-ticket-total">
            <span>Total</span>
            <span>₹{cart.total}</span>
          </div>
          {cart.eta !== null && (
            <p style={{ margin: "6px 0 0", fontSize: "0.875rem", color: "var(--muted)" }}>
              Estimated delivery: {cart.eta} min
            </p>
          )}
        </>
      )}

      {(overBudget || overCap || overEta) && (
        <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
          {overBudget && (
            <p className="tg-alert tg-alert-warn" style={{ fontSize: "0.82rem", padding: "6px 10px" }}>
              Above your profile budget of ₹{profile.budget}.
            </p>
          )}
          {overCap && (
            <p className="tg-alert tg-alert-error" style={{ fontSize: "0.82rem", padding: "6px 10px" }}>
              Exceeds active chat cap of ₹{pending.max_total}.
            </p>
          )}
          {overEta && (
            <p className="tg-alert tg-alert-error" style={{ fontSize: "0.82rem", padding: "6px 10px" }}>
              Exceeds active ETA cap of {pending.max_eta} min.
            </p>
          )}
        </div>
      )}

      {pending.has_pending_preview && !busy && (
        <div style={{ marginTop: 14 }}>
          {pending.pending_needs_extra && !pending.pending_extra_confirmed && (
            <p style={{ margin: "0 0 8px", fontSize: "0.82rem", color: "var(--warn)" }}>
              Above ₹2,000 — two confirmations are required.
            </p>
          )}
          <button type="button" onClick={onConfirm} className="tg-btn tg-btn-block">
            {confirmLabel}
          </button>
        </div>
      )}

      <div className="tg-ticket-kv">
        <span><strong>Diet:</strong> {profile.diet}</span>
        <span><strong>Allergens:</strong> {profile.allergens.length ? profile.allergens.map((a) => a.replace("_", " ")).join(", ") : "none"}</span>
        <span><strong>Address:</strong> {profile.address}</span>
        <span><strong>City:</strong> {profile.city}</span>
        <span><strong>Profile budget:</strong> ₹{profile.budget}</span>
        {pending.max_total !== null && <span><strong>Chat price cap:</strong> ₹{pending.max_total}</span>}
        {pending.max_eta !== null && <span><strong>Chat ETA cap:</strong> ≤{pending.max_eta} min</span>}
      </div>

      {meta && (
        <p style={{ margin: "10px 0 0", fontSize: "0.75rem", color: "var(--muted)" }}>
          Model: {meta}
        </p>
      )}
    </div>
  );
}

export default function ChatClient({ profile, initialQuery = "" }: { profile: ProfileSummary; initialQuery?: string }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState(() => initialQuery.slice(0, 500));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cart, setCart] = useState<Cart>({ restaurant: null, items: [], total: 0, eta: null });
  const [pending, setPending] = useState<PendingState>({
    pending_total: null, pending_needs_extra: false, pending_extra_confirmed: false, has_pending_preview: false, max_total: null, max_eta: null,
  });
  const [meta, setMeta] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadInitial() {
    setLoading(true);
    try {
      const res = await fetch("/api/chat");
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages ?? []);
      if (data.cart) setCart(data.cart);
      if (data.state) setPending(data.state);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadInitial(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sheetOpen]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setError("");
    setBusy(true);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        setError(d.message || d.error || "Request failed. Please try again.");
        setMessages((prev) => prev.slice(0, -1));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantText = "";
      const trace: ToolTrace[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "text") {
            assistantText += ev.delta;
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { role: "assistant", content: assistantText, tool_calls: [...trace] };
              return next;
            });
          } else if (ev.type === "tool_result") {
            trace.push({ name: ev.name, ok: ev.ok, summary: ev.summary });
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { role: "assistant", content: assistantText, tool_calls: [...trace] };
              return next;
            });
          } else if (ev.type === "done") {
            if (ev.cart) setCart(ev.cart);
            if (ev.state) {
              setPending({
                pending_total: ev.state.pending_total ?? null,
                pending_needs_extra: Boolean(ev.state.pending_needs_extra),
                pending_extra_confirmed: Boolean(ev.state.pending_extra_confirmed),
                has_pending_preview: Boolean(ev.state.pending_total !== null && ev.state.pending_shown_at),
                max_total: ev.state.max_total ?? null,
                max_eta: ev.state.max_eta ?? null,
              });
            }
            setMeta(`${ev.provider} / ${ev.model}`);
          } else if (ev.type === "error") {
            setError(ev.message || "Error during response.");
          }
        }
      }
    } catch {
      setError("Connection interrupted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  async function resetChat() {
    if (busy) return;
    setError("");
    const res = await fetch("/api/chat/reset", { method: "POST" });
    if (res.ok) {
      setMessages([]);
      setMeta("");
      setSheetOpen(false);
      setPending({ pending_total: null, pending_needs_extra: false, pending_extra_confirmed: false, has_pending_preview: false, max_total: null, max_eta: null });
      const cartRes = await fetch("/api/cart");
      if (cartRes.ok) setCart(await cartRes.json());
    } else {
      setError("Could not start a new chat.");
    }
  }

  const confirmLabel =
    pending.pending_needs_extra && pending.pending_extra_confirmed
      ? `Confirm ₹${pending.pending_total} (final yes)`
      : `Confirm order${pending.pending_total ? ` (₹${pending.pending_total})` : ""}`;

  return (
    <div className="tg-chat-page">
      <header className="tg-chat-topbar">
        <div className="tg-chat-topbar-inner">
          <div style={{ minWidth: 0 }}>
            <Link href="/" className="tg-brand" style={{ fontSize: "1.1rem" }}>
              <span className="tg-brand-mark" aria-hidden="true" />
              Twiggy Genie
            </Link>
            <p className="tg-chat-meta">
              {profile.city} · {profile.diet} · Avoid: {profile.allergens.length ? profile.allergens.map((a) => a.replace("_", " ")).join(", ") : "none"}
              {pending.max_total !== null ? ` · Cap ₹${pending.max_total}` : ""}
              {pending.max_eta !== null ? ` · ≤${pending.max_eta} min` : ""}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Link href="/profile" className="tg-btn tg-btn-secondary tg-btn-sm">Profile</Link>
            <button type="button" onClick={resetChat} disabled={busy} className="tg-btn tg-btn-secondary tg-btn-sm">
              New chat
            </button>
          </div>
        </div>
      </header>

      <div className="tg-chat-layout">
        <section className="tg-chat-col" aria-label="Conversation">
          <div className="tg-messages" aria-live="polite">
            {loading ? (
              <p style={{ color: "var(--muted)", margin: 0 }}>Loading conversation...</p>
            ) : messages.length === 0 ? (
              <div style={{ margin: "auto 0", padding: "12px 0", textAlign: "center", color: "var(--muted)" }}>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: "1.15rem", color: "var(--text)", margin: "0 0 6px" }}>
                  What sounds good today?
                </p>
                <p style={{ margin: 0, fontSize: "0.9375rem" }}>
                  Ask for a dish, a price cap, or a delivery time — Genie checks your {profile.diet} profile automatically.
                </p>
              </div>
            ) : null}

            {messages.map((m, i) => (
              <div key={m.id ?? i} className={`tg-msg ${m.role === "user" ? "tg-msg-user" : "tg-msg-assistant"}`}>
                <span className="tg-sr-only">{m.role === "user" ? "You:" : "Genie:"}</span>
                <div className={`tg-bubble ${m.role === "user" ? "tg-bubble-user" : "tg-bubble-assistant"}`}>
                  {m.content ? renderSafeText(m.content) : (busy && m.role === "assistant" ? "Thinking..." : "")}
                </div>
                {m.tool_calls && m.tool_calls.length > 0 && (
                  <div className="tg-tool-list">
                    {m.tool_calls.map((tc, j) => (
                      <details key={j} className="tg-tool-item">
                        <summary>
                          <span aria-hidden="true" style={{ color: tc.ok ? "var(--accent)" : "var(--error)" }}>{tc.ok ? "✓" : "✕"}</span>
                          <span>{toolLabel(tc.name)}</span>
                        </summary>
                        <div className="tg-tool-detail">
                          <div>Tool: {tc.name}</div>
                          <div>Result: {tc.summary}</div>
                        </div>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {error && (
            <p role="alert" className="tg-alert tg-alert-error" style={{ margin: "0 12px 8px", borderRadius: 4 }}>
              {error}
            </p>
          )}

          {/* Mobile order ticket bottom sheet — in normal flex flow so it NEVER covers messages or input */}
          <div className="tg-ticket-sheet">
            <div className="tg-sheet-bar">
              <button
                type="button"
                className="tg-sheet-toggle"
                aria-expanded={sheetOpen}
                aria-controls="mobile-ticket-body"
                onClick={() => setSheetOpen((v) => !v)}
              >
                <span>Order ticket</span>
                <span className="tg-pill">₹{cart.total}</span>
                <span style={{ fontSize: "0.78rem", color: "var(--accent)" }}>{sheetOpen ? "Hide" : "Show"}</span>
              </button>
              {pending.has_pending_preview && !busy && (
                <button type="button" onClick={() => sendMessage("yes")} className="tg-btn tg-btn-sm">
                  {pending.pending_needs_extra && pending.pending_extra_confirmed ? "Final yes" : "Confirm"}
                </button>
              )}
            </div>
            {sheetOpen && (
              <div id="mobile-ticket-body" className="tg-sheet-body">
                <TicketBody
                  cart={cart}
                  profile={profile}
                  pending={pending}
                  busy={busy}
                  confirmLabel={confirmLabel}
                  onConfirm={() => sendMessage("yes")}
                  meta={meta}
                />
              </div>
            )}
          </div>

          <form onSubmit={onSubmit} className="tg-composer">
            <label htmlFor="chat-input" className="tg-sr-only">Message Genie</label>
            <input
              id="chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for a dish, budget, or time..."
              disabled={busy}
              className="tg-input"
              maxLength={1000}
            />
            <button type="submit" disabled={busy || !input.trim()} className="tg-btn">
              {busy ? "..." : "Send"}
            </button>
          </form>
        </section>

        <aside className="tg-ticket-desktop" aria-label="Order ticket">
          <div className="tg-ticket-title">
            <span>Order ticket</span>
            <span style={{ fontFamily: "var(--font-body)", fontSize: "0.95rem", fontWeight: 700 }}>₹{cart.total}</span>
          </div>
          <TicketBody
            cart={cart}
            profile={profile}
            pending={pending}
            busy={busy}
            confirmLabel={confirmLabel}
            onConfirm={() => sendMessage("yes")}
            meta={meta}
          />
        </aside>
      </div>
    </div>
  );
}
