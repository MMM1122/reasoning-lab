import type { Metadata } from "next";
import { NotebookPage } from "@/labs/notebook/NotebookPage";

export const metadata: Metadata = { title: "Experiment Notebook" };
export default function Page() {
  return <NotebookPage />;
}
