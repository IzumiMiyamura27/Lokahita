import type { Metadata } from "next";
import DashboardClient from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "NGO dashboard",
  description: "Lifecycle board, donation acknowledgements, utilization proof and volunteer matches for your organisation.",
};

export default function DashboardPage() {
  return <DashboardClient />;
}
