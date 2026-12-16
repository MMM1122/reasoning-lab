import type { Metadata } from "next";
import { KnowledgeMapPage } from "@/labs/knowledge-map/KnowledgeMap";

export const metadata: Metadata = { title: "Knowledge Map" };
export default function Page() {
  return <KnowledgeMapPage />;
}
