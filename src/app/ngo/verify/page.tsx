import type { Metadata } from "next";
import VerifyClient from "@/components/VerifyClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "NGO verification",
  description: "Multi-step verification wizard — PAN, Darpan, 80G and bank proofs pre-screened by document AI.",
};

export default function VerifyPage() {
  return <VerifyClient />;
}
