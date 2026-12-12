import Link from "next/link";
import { MODULE_NAMES, planWith, type ModuleId } from "@/lib/plans";

/** Tela de uma função que não faz parte do plano atual. */
export function PlanLock({ module, title }: { module: ModuleId; title: string }) {
  const plan = planWith(module);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">{title}</h1>
      <div className="card space-y-3 text-sm text-slate-600">
        <p>
          🔒 <span className="font-semibold text-slate-800">{MODULE_NAMES[module]}</span> faz parte do plano{" "}
          {plan ? <span className="font-semibold">{plan.name}</span> : "maior"} em diante. Se você já usou antes, seus dados continuam guardados e voltam quando mudar de plano.
        </p>
        <Link href="/painel/assinatura" className="btn-primary inline-block px-4 py-2">Ver planos</Link>
      </div>
    </div>
  );
}
