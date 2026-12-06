import Image from "next/image";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { signOut } from "@/app/(auth)/actions";
import { PainelNav } from "@/components/PainelNav";

export default async function Layout({ children }: LayoutProps<"/painel">) {
  const { business } = await requireBusiness();
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/painel" className="flex items-center gap-2">
            <Image src="/brand/icone.svg" alt="" width={32} height={32} />
            <span className="font-semibold">{business.name}</span>
          </Link>
          <div className="flex items-center gap-2">
            <a href={`/${business.slug}`} target="_blank" className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20">
              Ver meu link
            </a>
            <form action={signOut}>
              <button className="rounded-lg px-2 py-1.5 text-xs text-white/70 hover:text-white">Sair</button>
            </form>
          </div>
        </div>
        <PainelNav />
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5">{children}</main>
    </div>
  );
}
