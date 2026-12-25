"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { safeInternalPath } from "../components/safeNext";
import SiteFooter from "../components/SiteFooter";
import SiteHeader from "../components/SiteHeader";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get("next");
  const nextPath = safeInternalPath(nextRaw, "/profile");
  const signupHref = nextRaw ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error === "INVALID_CREDENTIALS" ? "Invalid email or password." : data.error || "Log in failed. Please try again.");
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
        <h1>Log in</h1>
        <hr className="tg-rule-accent" />
        <p style={{ margin: "0 0 20px", color: "var(--muted)", fontSize: "0.95rem" }}>
          Welcome back. Sign in to view your profile or chat with Genie.
        </p>
        <form onSubmit={onSubmit}>
          <div className="tg-field">
            <label htmlFor="li-email" className="tg-label">Email</label>
            <input id="li-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="tg-input" />
          </div>
          <div className="tg-field">
            <label htmlFor="li-password" className="tg-label">Password</label>
            <div className="tg-input-row">
              <input
                id="li-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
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
          </div>
          {error && <p role="alert" className="tg-alert tg-alert-error" style={{ marginBottom: 16 }}>{error}</p>}
          <button type="submit" disabled={busy} className="tg-btn tg-btn-block">
            {busy ? "Logging in..." : "Log in"}
          </button>
        </form>
        <p style={{ margin: "20px 0 0", fontSize: "0.9375rem", color: "var(--muted)", textAlign: "center" }}>
          New here? <Link href={signupHref}>Sign up</Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <div className="tg-shell">
      <SiteHeader />
      <Suspense fallback={<main className="tg-main tg-main-narrow"><div className="tg-card"><p style={{ margin: 0, color: "var(--muted)" }}>Loading...</p></div></main>}>
        <LoginForm />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
