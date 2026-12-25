import Link from "next/link";

export default function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="tg-header">
      <div className="tg-header-inner">
        <Link href="/" className="tg-brand">
          <span className="tg-brand-mark" aria-hidden="true" />
          Twiggy Genie
        </Link>
        <nav className="tg-nav" aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/chat">Genie Chat</Link>
          {signedIn ? (
            <Link href="/profile">Profile</Link>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/signup" className="tg-btn tg-btn-sm">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
