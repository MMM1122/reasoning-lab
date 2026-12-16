import type { Metadata } from "next";
import { AgentsPage } from "@/labs/agents/AgentsPage";

export const metadata: Metadata = { title: "Intelligent Agent Laboratory" };
export default function Page() {
  return <AgentsPage />;
}
