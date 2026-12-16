import type { Metadata } from "next";
import { DecisionPage } from "@/labs/decision/DecisionPage";

export const metadata: Metadata = { title: "Decision Theory Laboratory" };
export default function Page() {
  return <DecisionPage />;
}
