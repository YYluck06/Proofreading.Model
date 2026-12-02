import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Youth Risk & Protection Screening",
  description:
    "Configuration-driven screening engine for youth risk and protection factors. Decision support only — not a diagnosis.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
