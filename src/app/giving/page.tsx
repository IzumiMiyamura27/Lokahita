import type { Metadata } from "next";
import GivingClient from "@/components/GivingClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My giving",
  description: "Your impact passport — every contribution, signature-verified, with FY 80G tax receipts.",
};

export default function GivingPage() {
  return <GivingClient />;
}
