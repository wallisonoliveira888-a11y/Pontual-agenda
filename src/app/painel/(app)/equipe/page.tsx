import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import type { Professional } from "@/lib/types";
import { dateKey, dayLabel, timeLabel, weekdayName } from "@/lib/time";
import { BlockForm, ProfessionalForm } from "./forms";
import { deleteBlock } from "./actions";

export const metadata: Metadata = { title: "Equipe" };

type Block = { id: string; professional_id: string; starts_at: string; ends_at: string; reason: string | null };

export default async function Page() {
  const { supabase, business } = await requireBusiness();
  const tz = business.timezone;
  const [{ data: professionals }, { data: blocks }] = await Promise.all([
    supabase.from("professionals").select("*").eq("business_id", business.id).order("sort").order("created_at").returns<Professional[]>(),
    supabase.from("blocks").select("*").eq("business_id", business.id).gte("ends_at", new Date().toISOString()).order("starts_at").returns<Block[]>(),
  ]);
  const profs = professionals ?? [];

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Equipe e horários</h1>
          <p className="text-sm text-slate-500">Dias e horários de trabalho de cada profissional, com intervalo de almoço. O link só mostra horários dentro do expediente.</p>
          {business.commissions_enabled && <p className="mt-1 text-sm text-slate-500">Comissão: porcentagem do valor de cada atendimento concluído. Veja quanto cada um tem a receber em <Link href="/painel/comissoes" className="font-semibold text-coral">Comissões</Link>.</p>}
        </div>
        {profs.map((p) => (
          <ProfessionalForm key={p.id} professional={p} canDelete={profs.length > 1} showCommission={business.commissions_enabled} showProductCommission={business.sales_enabled} />
        ))}
        <details className="card">
          <summary className="cursor-pointer font-semibold text-coral">+ Adicionar profissional</summary>
          <div className="mt-3"><ProfessionalForm showCommission={business.commissions_enabled} showProductCommission={business.sales_enabled} /></div>
        </details>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-navy">Folgas e bloqueios</h2>
          <p className="text-sm text-slate-500">Feche um dia inteiro (folga, feriado) ou só algumas horas. Ninguém consegue marcar nesse período.</p>
        </div>
        <div className="card"><BlockForm professionals={profs.map((p) => ({ id: p.id, name: p.name }))} /></div>
        {(blocks ?? []).length > 0 && (
          <ul className="space-y-2">
            {(blocks ?? []).map((b) => {
              const d1 = dateKey(new Date(b.starts_at), tz);
              const d2 = dateKey(new Date(b.ends_at), tz);
              const allDay = timeLabel(b.starts_at, tz) === "00:00" && timeLabel(b.ends_at, tz) === "23:59";
              return (
                <li key={b.id} className="card flex items-center justify-between gap-3 py-3">
                  <div className="text-sm">
                    <p className="font-medium">
                      {profs.find((p) => p.id === b.professional_id)?.name}: {weekdayName(d1, true)} {dayLabel(d1)}
                      {d2 !== d1 && <> até {weekdayName(d2, true)} {dayLabel(d2)}</>}
                      {allDay ? " (dia inteiro)" : `, ${timeLabel(b.starts_at, tz)} às ${timeLabel(b.ends_at, tz)}`}
                    </p>
                    {b.reason && <p className="text-slate-500">{b.reason}</p>}
                  </div>
                  <form action={deleteBlock}>
                    <input type="hidden" name="id" value={b.id} />
                    <button className="text-xs text-slate-400 hover:text-red-600">Remover</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
