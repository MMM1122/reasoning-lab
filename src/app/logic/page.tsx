import type { Metadata } from "next";
import { LogicPage } from "@/labs/logic/LogicPage";

export const metadata: Metadata = { title: "Logic Laboratory" };
export default function Page() {
  return <LogicPage />;
}
