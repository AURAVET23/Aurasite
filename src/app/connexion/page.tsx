import type { Metadata } from "next";
import { AuthForm } from "./AuthForm";

export const metadata: Metadata = { title: "Connexion ou création de compte", robots: { index: false, follow: true } };
export default function Page() {
  return <AuthForm />;
}
