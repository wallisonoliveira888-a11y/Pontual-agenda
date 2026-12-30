import Image from "next/image";
import Link from "next/link";
import { CONTACT_EMAIL, CONTACT_WHATSAPP, TERMS_UPDATED_LABEL } from "@/lib/legal";

export function LegalPage({ title, updated = TERMS_UPDATED_LABEL, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/">
          <Image src="/brand/logo-horizontal.svg" alt="Pontual Agenda" width={150} height={35} priority />
        </Link>
        <nav className="flex gap-4 text-sm text-slate-500">
          <Link href="/termos" className="hover:text-navy">Termos</Link>
          <Link href="/privacidade" className="hover:text-navy">Privacidade</Link>
        </nav>
      </header>
      <article className="legal mx-auto w-full max-w-3xl px-5 pb-16">
        <h1 className="text-3xl font-bold text-navy">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">Última atualização: {updated}</p>
        {children}
      </article>
    </main>
  );
}

export function Contact() {
  if (!CONTACT_EMAIL && !CONTACT_WHATSAPP) {
    return <>pelos canais de atendimento informados no painel do Pontual</>;
  }
  return (
    <>
      {CONTACT_EMAIL && <>pelo e-mail <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>}
      {CONTACT_EMAIL && CONTACT_WHATSAPP && " ou "}
      {CONTACT_WHATSAPP && <>pelo <a href={`https://wa.me/${CONTACT_WHATSAPP}`} target="_blank">WhatsApp de atendimento</a></>}
    </>
  );
}

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <span className={`flex justify-center gap-3 text-xs text-slate-400 ${className}`}>
      <Link href="/termos" className="hover:text-navy">Termos de Uso</Link>
      <Link href="/privacidade" className="hover:text-navy">Privacidade</Link>
    </span>
  );
}
