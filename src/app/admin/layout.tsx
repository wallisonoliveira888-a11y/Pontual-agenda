import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { email } = await requireAdmin();
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2">
            <Image src="/brand/icone.svg" alt="" width={32} height={32} />
            <span className="font-semibold">Pontual · Admin</span>
          </Link>
          <div className="flex items-center gap-3 text-xs text-white/70">
            <span className="hidden sm:inline">{email}</span>
            <Link href="/painel" className="rounded-lg bg-white/10 px-3 py-1.5 font-medium text-white hover:bg-white/20">Meu painel</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">{children}</main>
    </div>
  );
}
