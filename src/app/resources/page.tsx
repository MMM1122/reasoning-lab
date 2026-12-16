import type { Metadata } from "next";
import { ResourcesPage } from "@/labs/resources/ResourcesPage";

export const metadata: Metadata = { title: "Resources" };
export default function Page() {
  return <ResourcesPage />;
}
