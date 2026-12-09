import type { Metadata } from "next";
import { requireBusiness } from "@/lib/owner";
import { PlansScreen } from "./PlansScreen";

export const metadata: Metadata = { title: "Plano" };

export default async function Page({ searchParams }: PageProps<"/painel/assinatura">) {
  const { user, business } = await requireBusiness();
  const { pagamento } = await searchParams;
  return <PlansScreen business={business} email={user.email ?? ""} result={typeof pagamento === "string" ? pagamento : undefined} />;
}
