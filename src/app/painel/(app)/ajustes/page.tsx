import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireBusiness } from "@/lib/owner";
import { SettingsForm } from "./SettingsForm";
import { ShareLink } from "./ShareLink";
import { whatsappConfigured } from "@/lib/whatsapp";
import { lockedModules } from "@/lib/subscription";
import { getPlan } from "@/lib/plans";

export const metadata: Metadata = { title: "Ajustes" };

export default async function Page() {
  const { business, subscription: sub, access, modules } = await requireBusiness();
  const plan = getPlan(sub?.plan);
  const hasPlanMessages = access.state === "courtesy" || !plan || plan.whatsappMessages > 0;
  const whatsappAuto = !whatsappConfigured() ? "not_configured" : hasPlanMessages ? "on" : "no_plan";
  const h = await headers();
  const host = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const link = `${host.replace(/\/$/, "")}/${business.slug}`;
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-navy">Ajustes</h1>
      <ShareLink link={link} businessName={business.name} />
      <SettingsForm business={business} whatsappAuto={whatsappAuto} link={link} locked={lockedModules(business, modules).filter((m) => m !== "reports")} />
    </div>
  );
}
