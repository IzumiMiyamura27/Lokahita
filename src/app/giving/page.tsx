import type { Metadata } from "next";
import GivingClient from "@/components/GivingClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My giving",
  description: "Your giving ledger with payment acknowledgements and impact updates.",
};

export default function GivingPage() {
  return <GivingClient />;
}
