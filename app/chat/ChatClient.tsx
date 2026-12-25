"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

type ToolTrace = { name: string; args: unknown; ok: boolean; summary: string };
type Msg = { id?: string; role: "user" | "assistant"; content: string; tool_calls?: ToolTrace[] };
type Cart = { restaurant: string | null; items: Array<{ dish_id: string; name: string; qty: number; price: number }>; total: number; eta: number | null };
type PendingState = { pending_total: number | null; pending_needs_extra: boolean; pending_extra_confirmed: boolean; has_pending_preview: boolean; max_total: number | null; max_eta: number | null };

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
type ProfileSummary = { city: string; diet: string; allergens: string[]; budget: number; address: string };

export default function ChatClient({ profile }: { profile: ProfileSummary }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<Cart>({ restaurant: null, items: [], total: 0, eta: null });
  const [pending, setPending] = useState<PendingState>({
    pending_total: null, pending_needs_extra: false, pending_extra_confirmed: false, has_pending_preview: false, max_total: null, max_eta: null,
  });
  const [meta, setMeta] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadInitial() {
    const res = await fetch("/api/chat");
    if (!res.ok) return;
    const data = await res.json();
    setMessages(data.messages ?? []);
    if (data.cart) setCart(data.cart);
    if (data.state) setPending(data.state);
  }

  useEffect(() => { loadInitial(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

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
        setError(d.message || d.error || "Request failed.");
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
            trace.push({ name: ev.name, args: undefined, ok: ev.ok, summary: ev.summary });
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
    const res = await fetch("/api/chat/reset", { method: "POST" });
    if (res.ok) {
      setMessages([]);
      setMeta("");
      setError("");
      setPending({ pending_total: null, pending_needs_extra: false, pending_extra_confirmed: false, has_pending_preview: false, max_total: null, max_eta: null });
      const cartRes = await fetch("/api/cart");
      if (cartRes.ok) setCart(await cartRes.json());
    }
  }

  const overBudget = cart.total > profile.budget;
  const confirmLabel =
    pending.pending_needs_extra && pending.pending_extra_confirmed
      ? `Confirm ₹${pending.pending_total} order (final yes)`
      : `Confirm order${pending.pending_total ? ` (₹${pending.pending_total})` : ""}`;

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto", padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #ddd", paddingBottom: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Twiggy Genie</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#555" }}>
            {profile.city} · {profile.diet} · Avoid: {profile.allergens.length ? profile.allergens.join(", ") : "none"} · Budget: ₹{profile.budget}
            {pending.max_total !== null && <strong> · Chat cap: ₹{pending.max_total}</strong>}
            {pending.max_eta !== null && <strong> · ETA cap: ≤{pending.max_eta} min</strong>}
          </p>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Link href="/profile">Profile</Link>
          <button type="button" onClick={resetChat} disabled={busy}>New chat</button>
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 16, marginTop: 16 }}>
        <section style={{ display: "flex", flexDirection: "column", height: "72vh", border: "1px solid #ddd", borderRadius: 8 }}>
          <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            {messages.length === 0 && (
              <p style={{ color: "#666", margin: 0 }}>Ask Genie what you want to eat — e.g. &ldquo;something spicy under 300 in 30 minutes&rdquo;.</p>
            )}
            {messages.map((m, i) => (
              <div key={m.id ?? i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "85%" }}>
                <div style={{ padding: "8px 12px", borderRadius: 8, background: m.role === "user" ? "#111" : "#f2f2f2", color: m.role === "user" ? "#fff" : "#111", whiteSpace: "pre-wrap" }}>
                  {m.content ? renderSafeText(m.content) : (busy && m.role === "assistant" ? "Thinking..." : "")}
                </div>
                {m.tool_calls && m.tool_calls.length > 0 && (
                  <div style={{ marginTop: 4, fontSize: 12, color: "#555" }}>
                    {m.tool_calls.map((tc, j) => (
                      <div key={j}>{tc.ok ? "✓" : "✕"} <code>{tc.name}</code>: {tc.summary}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {error && <p style={{ color: "crimson", margin: "0 16px 8px", fontSize: 13 }}>{error}</p>}

          {pending.has_pending_preview && !busy && (
            <div style={{ padding: "8px 16px", background: "#fff8e1", borderTop: "1px solid #f0d78c", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13 }}>
                Preview ready: ₹{pending.pending_total}
                {pending.pending_needs_extra && !pending.pending_extra_confirmed ? " (above ₹2000 — 2 confirmations needed)" : ""}
              </span>
              <button type="button" onClick={() => sendMessage("yes")} style={{ padding: "6px 12px", fontWeight: 600 }}>
                {confirmLabel}
              </button>
            </div>
          )}

          <form onSubmit={onSubmit} style={{ display: "flex", gap: 8, padding: 12, borderTop: "1px solid #ddd" }}>
            <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tell Genie what you'd like to order..." disabled={busy} style={{ flex: 1, padding: 8 }} />
            <button type="submit" disabled={busy || !input.trim()} style={{ padding: "8px 16px" }}>{busy ? "..." : "Send"}</button>
          </form>
        </section>

        <aside style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16, alignSelf: "start" }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>Live Cart</h2>
          {cart.items.length === 0 ? (
            <p style={{ color: "#666", fontSize: 14, margin: 0 }}>Cart is empty.</p>
          ) : (
            <div style={{ fontSize: 14 }}>
              <p style={{ margin: "0 0 8px", fontWeight: 600 }}>{cart.restaurant}</p>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
                {cart.items.map((it) => (
                  <li key={it.dish_id} style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{it.qty}× {it.name}</span>
                    <span>₹{it.price * it.qty}</span>
                  </li>
                ))}
              </ul>
              <hr style={{ margin: "10px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                <span>Total</span>
                <span>₹{cart.total}</span>
              </div>
              {cart.eta !== null && <p style={{ margin: "6px 0 0", fontSize: 13, color: "#555" }}>ETA: {cart.eta} min</p>}
              {overBudget && <p style={{ margin: "8px 0 0", fontSize: 12, color: "#b45309" }}>Above your profile budget of ₹{profile.budget}.</p>}
              {pending.max_total !== null && cart.total > pending.max_total && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "crimson" }}>Exceeds active chat cap of ₹{pending.max_total}.</p>
              )}
              {pending.max_eta !== null && cart.eta !== null && cart.eta > pending.max_eta && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "crimson" }}>Exceeds active ETA cap of {pending.max_eta} min.</p>
              )}
            </div>
          )}
          <hr style={{ margin: "16px 0" }} />
          <p style={{ margin: 0, fontSize: 12, color: "#666" }}>Address: {profile.address}</p>
          {meta && <p style={{ margin: "6px 0 0", fontSize: 11, color: "#888" }}>Last turn: {meta}</p>}
        </aside>
      </div>
    </div>
  );
}
