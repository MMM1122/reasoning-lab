import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { Providers } from "@/components/layout/Providers";
import { Shell } from "@/components/layout/Shell";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  title: { default: "The Reasoning Lab", template: "%s · The Reasoning Lab" },
  description: "An interactive laboratory for the foundations of artificial intelligence: search, constraints, logic, planning, Bayesian networks, decisions, MDPs, reinforcement learning, games and meta-reasoning.",
};

export const viewport: Viewport = { themeColor: "#101713", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
        {/* Vercel Web Analytics: only in builds on Vercel, where /_vercel/insights is served (elsewhere the script would 404) */}
        {process.env.VERCEL === "1" && <Analytics />}
      </body>
    </html>
  );
}
