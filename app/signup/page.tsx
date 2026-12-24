"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

const fieldStyle = { display: "block", width: "100%", padding: "8px", marginTop: 4, boxSizing: "border-box" as const };

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        setError(data.error === "EMAIL_EXISTS" ? "An account with this email already exists." : data.error || "Sign up failed.");
        return;
      }
      router.push("/profile");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <h1>Sign up</h1>
      <form onSubmit={onSubmit} style={{ display: "grid", gap: 12 }}>
        <label>
          Email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={fieldStyle} />
        </label>
        <label>
          Password (min 8 characters)
          <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} style={fieldStyle} />
        </label>
        <label>
          Delivery address
          <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="12 MG Road" style={fieldStyle} />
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
        {error && <p style={{ color: "crimson", margin: 0 }}>{error}</p>}
        <button type="submit" disabled={busy} style={{ padding: "10px 16px" }}>
          {busy ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p style={{ marginTop: 16 }}>Already have an account? <Link href="/login">Log in</Link></p>
    </main>
  );
}
