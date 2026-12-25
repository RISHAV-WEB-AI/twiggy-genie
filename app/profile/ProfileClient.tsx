"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { ProfileDTO } from "../../lib/auth";
import CopyButton from "../components/CopyButton";
import SiteFooter from "../components/SiteFooter";
import SiteHeader from "../components/SiteHeader";

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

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
  const [tokenBusy, setTokenBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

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
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function generateToken() {
    setError("");
    setStatus("");
    setTokenBusy(true);
    try {
      const res = await fetch("/api/profile/token", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setError(data.error || "Could not generate MCP token.");
        return;
      }
      setMcpToken(data.token);
      setHasMcpToken(true);
      setStatus("New MCP token generated. Copy it now — it will not be shown again.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setTokenBusy(false);
    }
  }

  async function logout() {
    setLogoutBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLogoutBusy(false);
    }
  }

  return (
    <div className="tg-shell">
      <SiteHeader signedIn />
      <main className="tg-main tg-main-medium">
        <div className="tg-profile-head">
          <div>
            <h1>Profile</h1>
            <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "0.95rem" }}>
              Signed in as <strong>{initial.email}</strong>
            </p>
          </div>
          <div className="tg-cta-row">
            <Link href="/chat" className="tg-btn tg-btn-sm">Genie Chat</Link>
            <button type="button" onClick={logout} disabled={logoutBusy} className="tg-btn tg-btn-secondary tg-btn-sm">
              {logoutBusy ? "Logging out..." : "Log out"}
            </button>
          </div>
        </div>

        <form onSubmit={saveProfile} className="tg-profile-stack">
          <section className="tg-card" aria-labelledby="sec-delivery">
            <h2 id="sec-delivery" className="tg-section-title">Delivery</h2>
            <div style={{ marginTop: 16 }}>
              <div className="tg-field">
                <label htmlFor="pf-address" className="tg-label">Delivery address</label>
                <input id="pf-address" type="text" required value={address} onChange={(e) => setAddress(e.target.value)} className="tg-input" />
                <span className="tg-hint">All orders use this address.</span>
              </div>
              <div className="tg-field" style={{ marginBottom: 0 }}>
                <label htmlFor="pf-city" className="tg-label">City</label>
                <select id="pf-city" value={city} onChange={(e) => setCity(e.target.value)} className="tg-select">
                  {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <span className="tg-hint">Delivery ETAs are calculated from your city centre to each restaurant.</span>
              </div>
            </div>
          </section>

          <section className="tg-card" aria-labelledby="sec-diet">
            <h2 id="sec-diet" className="tg-section-title">Diet and allergens</h2>
            <div style={{ marginTop: 16 }}>
              <div className="tg-field">
                <label htmlFor="pf-diet" className="tg-label">Diet</label>
                <select id="pf-diet" value={diet} onChange={(e) => setDiet(e.target.value)} className="tg-select">
                  {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <fieldset className="tg-fieldset" style={{ marginBottom: 0 }}>
                <legend>Allergens to avoid</legend>
                <div className="tg-checkbox-grid">
                  {ALLERGENS.map((a) => (
                    <label key={a} className="tg-checkbox-label">
                      <input type="checkbox" checked={allergens.includes(a)} onChange={() => toggleAllergen(a)} />
                      <span>{a.replace("_", " ")}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>

          <section className="tg-card" aria-labelledby="sec-budget">
            <h2 id="sec-budget" className="tg-section-title">Budget</h2>
            <div style={{ marginTop: 16 }}>
              <div className="tg-field" style={{ marginBottom: 16 }}>
                <label htmlFor="pf-budget" className="tg-label">Typical order budget (INR)</label>
                <input id="pf-budget" type="number" required min={100} max={50000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="tg-input" />
                <span className="tg-hint">Genie warns you when a cart goes above this amount.</span>
              </div>
              <button type="submit" disabled={busy} className="tg-btn">
                {busy ? "Saving..." : "Save profile"}
              </button>
            </div>
          </section>
        </form>

        <section className="tg-card" style={{ marginTop: 20 }} aria-labelledby="sec-token">
          <h2 id="sec-token" className="tg-section-title">MCP token</h2>
          <p style={{ margin: "12px 0 14px", fontSize: "0.95rem", color: "var(--muted)" }}>
            {hasMcpToken
              ? "An MCP token is active (stored as a SHA-256 hash only). Generating a new token replaces the old one."
              : "No MCP token generated yet. Create one to connect an external MCP client to /mcp."}
          </p>
          <button type="button" onClick={generateToken} disabled={tokenBusy} className="tg-btn tg-btn-secondary">
            {tokenBusy ? "Generating..." : hasMcpToken ? "Generate new MCP token" : "Generate MCP token"}
          </button>
          {mcpToken && (
            <div className="tg-token-box" role="status">
              <p style={{ margin: 0, fontWeight: 700, color: "var(--warn)" }}>
                Warning: copy this token now. It is shown only once and cannot be retrieved later.
              </p>
              <code className="tg-token-value">{mcpToken}</code>
              <CopyButton text={mcpToken} label="Copy token" />
            </div>
          )}
        </section>

        {status && <p role="status" className="tg-alert tg-alert-ok" style={{ marginTop: 16 }}>{status}</p>}
        {error && <p role="alert" className="tg-alert tg-alert-error" style={{ marginTop: 16 }}>{error}</p>}
      </main>
      <SiteFooter />
    </div>
  );
}
