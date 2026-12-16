import type { Metadata } from "next";
import LoginClient from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Access your Lokahita giving ledger, matched needs and payment receipts.",
};

export default function LoginPage() {
  return <LoginClient />;
}
