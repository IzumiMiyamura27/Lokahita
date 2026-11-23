import type { Metadata } from "next";
import RegisterClient from "@/components/RegisterClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create account",
  description: "Join Lokahita as a donor, volunteer or NGO — every action lands on the public trust ledger.",
};

export default function RegisterPage() {
  return <RegisterClient />;
}
