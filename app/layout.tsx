import type { ReactNode } from "react";

export const metadata = {
  title: "Twiggy Genie",
  description: "Food ordering backend, MCP server, and Genie assistant",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
