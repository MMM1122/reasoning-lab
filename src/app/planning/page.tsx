import type { Metadata } from "next";
import { PlanningPage } from "@/labs/planning/PlanningPage";

export const metadata: Metadata = { title: "Planning Laboratory" };
export default function Page() {
  return <PlanningPage />;
}
