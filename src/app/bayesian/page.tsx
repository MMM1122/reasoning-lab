import type { Metadata } from "next";
import { BayesPage } from "@/labs/bayesian/BayesPage";

export const metadata: Metadata = { title: "Bayesian Universe" };
export default function Page() {
  return <BayesPage />;
}
