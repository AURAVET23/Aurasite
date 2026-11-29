import type { Metadata } from "next";
import { Checkout } from "./Checkout";

export const metadata: Metadata = { title: "Commander", robots: { index: false, follow: false } };
export default function Page() {
  return <Checkout />;
}
