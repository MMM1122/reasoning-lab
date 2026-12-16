import type { Metadata } from "next";
import { CSPPage } from "@/labs/constraints/CSPPage";

export const metadata: Metadata = { title: "Constraint Satisfaction Laboratory" };
export default function Page() {
  return <CSPPage />;
}
