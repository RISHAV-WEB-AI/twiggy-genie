"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { ProfileDTO } from "../../lib/auth";

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

const fieldStyle = { display: "block", width: "100%", padding: "8px", marginTop: 4, boxSizing: "border-box" as const };

export default function ProfileClient({ initial }: { initial: ProfileDTO }) {
  const router = useRouter();
  const [address, setAddress] = useState(initial.address);
  const [city, setCity] = useState(initial.city);
  const [diet, setDiet] = useState<string>(initial.diet);
  const [allergens, setAllergens] = useState<string[]>(initial.allergens);
  const [budget, setBudget] = useState(initial.budget);
  const [hasMcpToken, setHasMcpToken] = useState(initial.has_mcp_token);
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, city, diet, allergens, budget: Number(budget) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save profile.");
        return;
      }
      setStatus("Profile saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function generateToken() {
    setError("");
    setStatus("");
    const res = await fetch("/api/profile/token", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      setError(data.error || "Could not generate MCP token.");
      return;
    }
    setMcpToken(data.token);
    setHasMcpToken(true);
    setStatus("New MCP token generated. Copy it now — it will not be shown again.");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <main style={{ maxWidth: 520, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Profile</h1>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}><Link href="/chat">Genie Chat</Link><button type="button" onClick={logout}>Log out</button></div>
      </div>
      <p style={{ marginTop: 0 }}>Signed in as <strong>{initial.email}</strong></p>

      <form onSubmit={saveProfile} style={{ display: "grid", gap: 12 }}>
        <label>
          Delivery address
          <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} style={fieldStyle} />
        </label>
        <label>
          City
          <select value={city} onChange={(e) => setCity(e.target.value)} style={fieldStyle}>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          Diet
          <select value={diet} onChange={(e) => setDiet(e.target.value)} style={fieldStyle}>
            {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <fieldset style={{ padding: 8 }}>
          <legend>Allergens to avoid</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {ALLERGENS.map((a) => (
              <label key={a}>
                <input type="checkbox" checked={allergens.includes(a)} onChange={() => toggleAllergen(a)} /> {a}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Budget (INR)
          <input type="number" required min={100} max={50000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} style={fieldStyle} />
        </label>
        <button type="submit" disabled={busy} style={{ padding: "10px 16px" }}>
          {busy ? "Saving..." : "Save profile"}
        </button>
      </form>

      <hr style={{ margin: "24px 0" }} />

      <section>
        <h2>MCP Bearer Token</h2>
        <p>{hasMcpToken ? "An MCP token is active (stored as SHA-256 hash only). Generating a new one replaces it." : "No MCP token generated yet."}</p>
        <button type="button" onClick={generateToken} style={{ padding: "8px 14px" }}>
          {hasMcpToken ? "Generate new MCP token" : "Generate MCP token"}
        </button>
        {mcpToken && (
          <div style={{ marginTop: 12, padding: 12, border: "1px solid #999", background: "#f7f7f7" }}>
            <p style={{ margin: "0 0 8px", fontWeight: "bold" }}>Copy this token now (shown once):</p>
            <code style={{ wordBreak: "break-all" }}>{mcpToken}</code>
            <div style={{ marginTop: 8 }}>
              <button type="button" onClick={() => navigator.clipboard?.writeText(mcpToken)}>Copy token</button>
            </div>
          </div>
        )}
      </section>

      {status && <p style={{ color: "green", marginTop: 16 }}>{status}</p>}
      {error && <p style={{ color: "crimson", marginTop: 16 }}>{error}</p>}
    </main>
  );
}
