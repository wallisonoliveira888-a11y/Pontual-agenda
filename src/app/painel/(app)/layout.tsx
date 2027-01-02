import Image from "next/image";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { signOut } from "@/app/(auth)/actions";
import { PainelNav } from "@/components/PainelNav";
import { accessOf } from "@/lib/subscription";
import { PlansScreen, freshSubscription } from "./assinatura/PlansScreen";
import { acceptedCurrentTerms } from "@/lib/legal";
import { AcceptTerms } from "./AcceptTerms";
import { isAdminEmail } from "@/lib/admin";

export default async function Layout({ children }: LayoutProps<"/painel">) {
  const { user, business, access: planAccess } = await requireBusiness();
  let access = planAccess;
  // Antes de bloquear, confere no Mercado Pago se o pagamento já caiu
  if (access.state === "blocked") access = accessOf(await freshSubscription(business));
  const blocked = access.state === "blocked";
  const needsTerms = !acceptedCurrentTerms(user.user_metadata);
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/painel" className="flex items-center gap-2">
            <Image src="/brand/icone.svg" alt="" width={32} height={32} />
            <span className="font-semibold">{business.name}</span>
          </Link>
          <div className="flex items-center gap-2">
            {isAdminEmail(user.email) && (
              <Link href="/admin" className="rounded-lg bg-coral px-3 py-1.5 text-xs font-semibold hover:bg-coral-dark">
                Admin
              </Link>
            )}
            <a href={`/${business.slug}`} target="_blank" className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20">
              Ver meu link
            </a>
            <form action={signOut}>
              <button className="rounded-lg px-2 py-1.5 text-xs text-white/70 hover:text-white">Sair</button>
            </form>
          </div>
        </div>
        <PainelNav modules={{ stock: business.stock_enabled === true || business.sales_enabled === true, reviews: business.reviews_enabled === true, packages: business.packages_enabled === true, gallery: business.gallery_enabled === true, reminders: business.reminder_enabled === true || business.return_enabled === true }} />
      </header>
      {(access.state === "grace" || (access.state === "trial" && access.daysLeft <= 7)) && (
        <Link href="/painel/assinatura" className={`block px-4 py-2 text-center text-sm font-medium ${access.state === "grace" ? "bg-amber-100 text-amber-900" : "bg-sky-50 text-sky-900"}`}>
          {access.state === "grace"
            ? "Seu plano venceu. Renove para não perder o acesso."
            : `Teste grátis: ${access.daysLeft <= 1 ? "último dia" : `faltam ${access.daysLeft} dias`}. Ver planos`}
        </Link>
      )}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5">
        {needsTerms ? (
          <AcceptTerms updated={Boolean(user.user_metadata.terms_version)} />
        ) : blocked ? <PlansScreen business={business} email={user.email ?? ""} blocked /> : children}
      </main>
    </div>
  );
}
