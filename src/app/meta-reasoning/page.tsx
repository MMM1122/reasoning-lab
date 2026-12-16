import type { Metadata } from "next";
import { MetaPage } from "@/labs/meta-reasoning/MetaPage";

export const metadata: Metadata = { title: "Meta-Reasoning Research Laboratory" };
export default function Page() {
  return <MetaPage />;
}
