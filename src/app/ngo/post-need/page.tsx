import type { Metadata } from "next";
import PostNeedClient from "@/components/PostNeedClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Post a need",
  description: "Describe what your NGO needs in one plain sentence; Lokahita organizes it for instant donor and volunteer matching.",
};

export default function PostNeedPage() {
  return <PostNeedClient />;
}
