import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ maxWidth: 640, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <h1>Twiggy Genie</h1>
      <p>MCP server is available at /mcp.</p>
      <nav style={{ display: "flex", gap: 16, marginTop: 16 }}>
        <Link href="/signup">Sign up</Link>
        <Link href="/login">Log in</Link>
        <Link href="/chat">Genie Chat</Link>
        <Link href="/profile">Profile</Link>
      </nav>
    </main>
  );
}
