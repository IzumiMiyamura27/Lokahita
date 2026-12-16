import type { Metadata } from "next";
import VerifyClient from "@/components/VerifyClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "NGO verification",
  description: "Multi-step NGO review wizard for PAN, Darpan, 80G and bank details.",
};

export default function VerifyPage() {
  return <VerifyClient />;
}
