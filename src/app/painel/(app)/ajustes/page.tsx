import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireBusiness } from "@/lib/owner";
import { SettingsForm } from "./SettingsForm";
import { ShareLink } from "./ShareLink";

export const metadata: Metadata = { title: "Ajustes" };

export default async function Page() {
  const { business } = await requireBusiness();
  const h = await headers();
  const host = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const link = `${host.replace(/\/$/, "")}/${business.slug}`;
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-navy">Ajustes</h1>
      <ShareLink link={link} businessName={business.name} />
      <SettingsForm business={business} />
    </div>
  );
}
