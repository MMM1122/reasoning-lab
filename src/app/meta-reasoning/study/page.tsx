import type { Metadata } from "next";
import { StudyPage } from "@/labs/meta-reasoning/StudyPage";

export const metadata: Metadata = { title: "How the selection study was run · Meta-Reasoning" };
export default function Page() {
  return <StudyPage />;
}
