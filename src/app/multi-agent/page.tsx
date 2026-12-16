import type { Metadata } from "next";
import { GamesPage } from "@/labs/multi-agent/GamesPage";

export const metadata: Metadata = { title: "Multi-Agent Laboratory" };
export default function Page() {
  return <GamesPage />;
}
