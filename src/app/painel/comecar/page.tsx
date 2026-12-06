import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwner } from "@/lib/owner";
import { OnboardingForm } from "./OnboardingForm";

export const metadata: Metadata = { title: "Começar" };

export default async function Page() {
  const { user, business } = await getOwner();
  if (business) redirect("/painel");
  const name = (user.user_metadata?.name as string | undefined) ?? "";
  return <OnboardingForm ownerName={name} />;
}
