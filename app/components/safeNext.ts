export function safeInternalPath(raw: string | null | undefined, fallback = "/profile"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  return raw;
}
