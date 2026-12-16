import type { Metadata } from "next";
import { SearchPage } from "@/labs/search/SearchPage";

export const metadata: Metadata = { title: "Search Laboratory" };
export default function Page() {
  return <SearchPage />;
}
