import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/profile");
  }

  if (user.role === "NGO") {
    redirect("/ngo/dashboard");
  } else if (user.role === "ADMIN") {
    redirect("/admin/verifications");
  } else {
    redirect("/giving");
  }
}
