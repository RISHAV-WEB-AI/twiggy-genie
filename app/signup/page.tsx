"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { safeInternalPath } from "../components/safeNext";
import SiteFooter from "../components/SiteFooter";
import SiteHeader from "../components/SiteHeader";

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get("next");
  const nextPath = safeInternalPath(nextRaw, "/profile");
  const loginHref = nextRaw ? `/login?next=${encodeURIComponent(nextPath)}` : "/login";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, address, city, diet, allergens, budget: Number(budget) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error === "EMAIL_EXISTS" ? "An account with this email already exists." : data.error || "Sign up failed. Please check your details.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="tg-main tg-main-narrow">
      <div className="tg-card">
        <h1>Sign up</h1>
        <hr className="tg-rule-accent" />
        <p style={{ margin: "0 0 20px", color: "var(--muted)", fontSize: "0.95rem" }}>
          Set your delivery address and dietary rules once so every order stays safe.
        </p>
        <form onSubmit={onSubmit}>
          <div className="tg-field">
            <label htmlFor="su-email" className="tg-label">Email</label>
            <input id="su-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="tg-input" />
          </div>
          <div className="tg-field">
            <label htmlFor="su-password" className="tg-label">Password</label>
            <div className="tg-input-row">
              <input
                id="su-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="tg-input"
              />
              <button
                type="button"
                className="tg-pw-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <span className="tg-hint">At least 8 characters.</span>
          </div>
          <div className="tg-field">
            <label htmlFor="su-address" className="tg-label">Delivery address</label>
            <input id="su-address" type="text" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="12 MG Road" className="tg-input" />
          </div>
          <div className="tg-field">
            <label htmlFor="su-city" className="tg-label">City</label>
            <select id="su-city" value={city} onChange={(e) => setCity(e.target.value)} className="tg-select">
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="tg-field">
            <label htmlFor="su-diet" className="tg-label">Diet</label>
            <select id="su-diet" value={diet} onChange={(e) => setDiet(e.target.value)} className="tg-select">
              {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <fieldset className="tg-fieldset">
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
          <div className="tg-field">
            <label htmlFor="su-budget" className="tg-label">Typical budget (INR)</label>
            <input id="su-budget" type="number" required min={100} max={50000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="tg-input" />
          </div>
          {error && <p role="alert" className="tg-alert tg-alert-error" style={{ marginBottom: 16 }}>{error}</p>}
          <button type="submit" disabled={busy} className="tg-btn tg-btn-block">
            {busy ? "Creating account..." : "Create account"}
          </button>
        </form>
        <p style={{ margin: "20px 0 0", fontSize: "0.9375rem", color: "var(--muted)", textAlign: "center" }}>
          Already have an account? <Link href={loginHref}>Log in</Link>
        </p>
      </div>
    </main>
  );
}

export default function SignupPage() {
  return (
    <div className="tg-shell">
      <SiteHeader />
      <Suspense fallback={<main className="tg-main tg-main-narrow"><div className="tg-card"><p style={{ margin: 0, color: "var(--muted)" }}>Loading...</p></div></main>}>
        <SignupForm />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
