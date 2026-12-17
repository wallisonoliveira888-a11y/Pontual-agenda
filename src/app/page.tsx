import Image from "next/image";
import Link from "next/link";
import { LegalLinks } from "@/components/LegalPage";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Image src="/brand/logo-horizontal.svg" alt="Pontual Agenda" width={170} height={40} priority />
        <Link href="/entrar" className="btn-ghost">Entrar</Link>
      </header>

      <section className="mx-auto w-full max-w-5xl px-5 pb-16 pt-8 sm:pt-16">
        <h1 className="max-w-2xl text-4xl font-bold leading-tight text-navy sm:text-5xl">
          A agenda do seu negócio, <span className="text-coral">sem furo e sem papel.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-slate-600">
          Seus clientes marcam pelo link, a qualquer hora, sem baixar nada. Você acompanha tudo pelo
          celular ou computador.
        </p>
        <p className="mt-3 max-w-xl text-sm text-slate-500">
          Para barbearias, salões e cabeleireiras, lash designers, estética facial e corporal, estética automotiva e
          qualquer negócio com horário marcado.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/cadastro" className="btn-primary px-6 py-3 text-base">Criar minha agenda grátis</Link>
          <Link href="/entrar" className="btn-ghost px-6 py-3 text-base">Já tenho conta</Link>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            ["Link de agendamento", "Divulgue no Instagram, WhatsApp e Google. O cliente escolhe serviço, profissional e horário."],
            ["Agenda no celular", "Veja o dia, marque horários na hora, encaixe clientes e conclua atendimentos."],
            ["Do seu jeito", "Você decide os serviços, tempos, preços, horários de trabalho e as regras de agendamento."],
          ].map(([t, d]) => (
            <div key={t} className="card">
              <h3 className="font-semibold text-navy">{t}</h3>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="mt-auto py-6">
        <LegalLinks />
      </footer>
    </main>
  );
}
