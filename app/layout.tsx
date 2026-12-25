import type { ReactNode } from "react";
import type { Viewport } from "next";
import { Libre_Caslon_Text, Source_Sans_3 } from "next/font/google";
import "./globals.css";

const libreCaslon = Libre_Caslon_Text({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-libre-caslon",
  display: "swap",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-source-sans",
  display: "swap",
});

export const metadata = {
  title: "Twiggy Genie",
  description: "Dietary-safe food ordering with a remote MCP server and Genie chat assistant.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${libreCaslon.variable} ${sourceSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
