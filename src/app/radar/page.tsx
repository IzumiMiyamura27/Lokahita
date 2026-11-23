import type { Metadata } from "next";
import RadarClient from "@/components/RadarClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Proximity radar",
  description: "Scan for verified organisations and open needs within 20 km of where you are right now.",
  alternates: { canonical: "/radar" },
};

export default function RadarPage() {
  return <RadarClient />;
}
