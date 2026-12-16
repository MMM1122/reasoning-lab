import type { Metadata } from "next";
import { MDPPage } from "@/labs/mdp/MDPPage";

export const metadata: Metadata = { title: "Markov Decision Process Laboratory" };
export default function Page() {
  return <MDPPage />;
}
