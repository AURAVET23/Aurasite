import type { Metadata } from "next";
import { CartPage } from "./CartPage";

export const metadata: Metadata = { title: "Mon panier", robots: { index: false, follow: true } };
export default function Page() {
  return <CartPage />;
}
