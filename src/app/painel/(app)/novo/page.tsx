import type { Metadata } from "next";
import { requireBusiness } from "@/lib/owner";
import type { Combo, Professional, Service } from "@/lib/types";
import { dateKey } from "@/lib/time";
import { NewAppointmentForm } from "./NewAppointmentForm";
import { getSegment } from "@/lib/segments";

export const metadata: Metadata = { title: "Novo horário" };

export default async function Page({ searchParams }: PageProps<"/painel/novo">) {
  const { supabase, business } = await requireBusiness();
  const { d, nome, tel } = await searchParams;
  const [{ data: services }, { data: combos }, { data: professionals }] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).eq("active", true).order("sort").returns<Service[]>(),
    supabase.from("combos").select("*, combo_services(service_id)").eq("business_id", business.id).eq("active", true).returns<Combo[]>(),
    supabase.from("professionals").select("*").eq("business_id", business.id).eq("active", true).order("sort").returns<Professional[]>(),
  ]);
  const today = dateKey(new Date(), business.timezone);
  const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today ? d : today;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Novo horário</h1>
      <NewAppointmentForm
        services={services ?? []} combos={combos ?? []}
        professionals={(professionals ?? []).map((p) => ({ id: p.id, name: p.name }))}
        initialDate={date}
        notesExample={getSegment(business.business_type).ex.notes}
        askAddress={(business.home_service_mode ?? "off") !== "off"}
        initialName={typeof nome === "string" ? nome : ""}
        initialPhone={typeof tel === "string" ? tel : ""}
      />
    </div>
  );
}
