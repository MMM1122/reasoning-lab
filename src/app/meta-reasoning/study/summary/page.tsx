import type { Metadata } from "next";
import { StudySummaryPage } from "@/labs/meta-reasoning/StudySummary";

export const metadata: Metadata = { title: "The selection study on one page · Meta-Reasoning" };
export default function Page() {
  return <StudySummaryPage />;
}
