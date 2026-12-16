import type { Metadata } from "next";
import { ExamLab } from "@/labs/exam/ExamLab";

export const metadata: Metadata = { title: "Exam Laboratory" };
export default function Page() {
  return <ExamLab />;
}
