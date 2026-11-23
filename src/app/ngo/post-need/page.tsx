import type { Metadata } from "next";
import PostNeedClient from "@/components/PostNeedClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Post a need",
  description: "Type one plain sentence; the extraction engine structures, scores and vector-indexes it for instant matching.",
};

export default function PostNeedPage() {
  return <PostNeedClient />;
}
