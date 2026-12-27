import type { Metadata } from "next";
import { Barlow_Condensed, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const body = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "TeemoStillOpen — Fearless Draft & Macro Scouting War Room",
  description:
    "Fearless Draft & Macro Scouting War Room — Because by Game 5, Teemo might actually be open. Real Cloud9 Kia series from the official GRID starter dataset, Comfort Cliff scouting, Bo5 Draft Debt and What-If Replay.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable}`}>{children}</body>
    </html>
  );
}
