import type { Metadata } from "next";
import { SearchResults } from "./SearchResults";

export const metadata: Metadata = { title: "Recherche", robots: { index: false, follow: true } };

export default function SearchPage() {
  return <SearchResults />;
}
