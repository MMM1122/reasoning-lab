import type { Metadata } from "next";
import { RLPage } from "@/labs/reinforcement/RLPage";

export const metadata: Metadata = { title: "Reinforcement Learning Laboratory" };
export default function Page() {
  return <RLPage />;
}
