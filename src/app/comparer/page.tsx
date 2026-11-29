import type { Metadata } from "next";
import { Compare } from "./Compare";

export const metadata: Metadata = { title: "Comparer des produits", robots: { index: false, follow: true } };
export default function Page() {
  return <Compare />;
}
