import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser, publicUser } from "@/lib/auth";
import SettingsClient from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account Settings",
  description: "Manage your name, address, city, and giving preferences on Lokahita.",
};

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/settings");
  }

  return (
    <SettingsClient
      initialUser={{
        ...publicUser(user),
        lat: user.lat ?? null,
        lng: user.lng ?? null,
      }}
    />
  );
}
