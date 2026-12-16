import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { Providers } from "@/components/layout/Providers";
import { Shell } from "@/components/layout/Shell";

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
      </body>
    </html>
  );
}
