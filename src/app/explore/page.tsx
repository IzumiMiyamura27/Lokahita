import type { Metadata } from "next";
import ExploreClient from "@/components/ExploreClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore needs",
  description: "Browse live NGO needs ranked by meaning, proximity and urgency — then act in one tap.",
};

export default function ExplorePage() {
  return <ExploreClient />;
}
