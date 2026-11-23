import type { Metadata } from "next";
import AdminClient from "@/components/AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — verification queue",
  description: "AI pre-screened NGO verification files with side-by-side document review and one-click state transitions.",
};

export default function AdminPage() {
  return <AdminClient />;
}
