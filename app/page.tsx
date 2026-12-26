import Link from "next/link";
import { userFromSession } from "../lib/auth";
import CopyButton from "./components/CopyButton";
import SiteFooter from "./components/SiteFooter";
import SiteHeader from "./components/SiteHeader";

export const dynamic = "force-dynamic";

const EXAMPLES = [
  "Order something spicy under 300 in 20 minutes",
  "Suggest a filling lunch within my budget",
  "Order a vegetarian dinner under 350 and preview it",
];

const MCP_URL = "https://twiggy-genie-eta-coral.vercel.app/mcp";

export default async function HomePage() {
  const user = await userFromSession();
  const signedIn = Boolean(user);

  return (
    <div className="tg-shell">
      <SiteHeader signedIn={signedIn} />
      <main className="tg-main">
        <section className="tg-hero">
          <h1>Twiggy Genie</h1>
          <hr className="tg-rule-accent" />
          <p className="tg-hero-lead">
            Food ordering that checks your diet, allergens, price cap, and delivery time before anything reaches the kitchen.
          </p>
          <div className="tg-cta-row">
            {signedIn ? (
              <>
                <Link href="/chat" className="tg-btn">Open Genie Chat</Link>
                <Link href="/profile" className="tg-btn tg-btn-secondary">Edit Profile</Link>
              </>
            ) : (
              <>
                <Link href="/signup" className="tg-btn">Sign up</Link>
                <Link href="/login" className="tg-btn tg-btn-secondary">Log in</Link>
              </>
            )}
          </div>
        </section>

        <section className="tg-section" aria-labelledby="examples-heading">
          <h2 id="examples-heading">Try a request</h2>
          <p className="tg-section-sub">
            Select an example to open Genie Chat with the message filled in. Nothing is sent automatically.
          </p>
          <div className="tg-grid-3">
            {EXAMPLES.map((q) => (
              <Link key={q} href={`/chat?q=${encodeURIComponent(q)}`} className="tg-example-card">
                <p className="tg-example-quote">&ldquo;{q}&rdquo;</p>
                <span className="tg-example-meta">Open in Genie Chat &rarr;</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="tg-section" aria-labelledby="safety-heading">
          <h2 id="safety-heading">How your order stays safe</h2>
          <p className="tg-section-sub">
            Every rule is enforced in server code, not just in prompts.
          </p>
          <div className="tg-grid-3">
            <div className="tg-card tg-card-compact">
              <span className="tg-safe-num">I. Diet &amp; allergens</span>
              <p style={{ margin: 0, fontSize: "0.95rem" }}>
                Every add, preview, and place re-checks your diet (veg, jain, eggetarian, nonveg), allergens, and restaurant opening hours in IST.
              </p>
            </div>
            <div className="tg-card tg-card-compact">
              <span className="tg-safe-num">II. Order preview</span>
              <p style={{ margin: 0, fontSize: "0.95rem" }}>
                Preview creates a single-use confirmation id bound to your user, cart, total, and profile address, valid for 5 minutes. Any cart edit voids it.
              </p>
            </div>
            <div className="tg-card tg-card-compact">
              <span className="tg-safe-num">III. Your yes</span>
              <p style={{ margin: 0, fontSize: "0.95rem" }}>
                In Genie chat, ordering requires your explicit yes to an earlier preview — and a second yes above ₹2,000. Outside MCP clients are protected by the confirmation id (plus <code>confirmed_total</code> above ₹2,000).
              </p>
            </div>
          </div>
        </section>

        <section className="tg-section" aria-labelledby="mcp-heading">
          <h2 id="mcp-heading">Connect via remote MCP</h2>
          <p className="tg-section-sub">
            Use the same 8 ordering tools from MCP Inspector, Claude Desktop, or Cursor.
          </p>
          <div className="tg-card">
            <span className="tg-label">Remote MCP URL (Streamable HTTP)</span>
            <div className="tg-code-box">
              <code>{MCP_URL}</code>
              <CopyButton text={MCP_URL} label="Copy URL" />
            </div>
            <ol className="tg-steps">
              <li>Sign up or log in, then open <Link href="/profile">Profile</Link> to generate a personal MCP bearer token (shown once).</li>
              <li>Configure your MCP client with the URL above and header <code>Authorization: Bearer &lt;your-token&gt;</code>.</li>
              <li>Available tools: <code>search_restaurants</code>, <code>get_menu</code>, <code>add_to_cart</code>, <code>view_cart</code>, <code>preview_order</code>, <code>place_order</code>, <code>track_order</code>, <code>cancel_order</code>.</li>
            </ol>
            <p className="tg-label" style={{ marginTop: 18, marginBottom: 6 }}>Cursor</p>
            <pre className="tg-pre" style={{ marginTop: 0 }}>{JSON.stringify({
              mcpServers: {
                "twiggy-genie": {
                  url: MCP_URL,
                  headers: { Authorization: "Bearer <YOUR_MCP_TOKEN>" },
                },
              },
            }, null, 2)}</pre>
            <p className="tg-label" style={{ marginTop: 18, marginBottom: 6 }}>Claude Desktop</p>
            <pre className="tg-pre" style={{ marginTop: 0 }}>{JSON.stringify({
              mcpServers: {
                "twiggy-genie": {
                  command: "npx",
                  args: ["-y", "mcp-remote", MCP_URL, "--header", "Authorization:${AUTH_HEADER}"],
                  env: { AUTH_HEADER: "Bearer <YOUR_MCP_TOKEN>" },
                },
              },
            }, null, 2)}</pre>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
