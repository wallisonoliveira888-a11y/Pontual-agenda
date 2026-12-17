"use server";

import { redirect } from "next/navigation";
import { getOwner } from "@/lib/owner";
import { getSegment, isSegmentId } from "@/lib/segments";

export async function createBusiness(_: { error?: string } | undefined, formData: FormData) {
  const { supabase, user } = await getOwner();
  const rawType = String(formData.get("business_type") ?? "barbearia");
  const type = isSegmentId(rawType) ? rawType : "barbearia";
  const { error } = await supabase.rpc("create_business", {
    p_name: String(formData.get("name") ?? "").trim(),
    p_slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
    p_owner_name: String(formData.get("owner_name") ?? "").trim(),
    p_business_type: type,
  });
  if (error) return { error: error.message };
  await setupSegment(supabase, user.id, type);
  redirect("/painel?bemvindo=1");
}

/**
 * Prepara o estabelecimento recém-criado para o ramo escolhido: serviços e combinações de exemplo
 * (preço em branco), prêmio da fidelidade e ajustes de agenda. Falhas aqui não travam o cadastro:
 * o dono pode cadastrar tudo à mão.
 */
async function setupSegment(supabase: Awaited<ReturnType<typeof getOwner>>["supabase"], ownerId: string, type: string) {
  const seg = getSegment(type);
  try {
    const { data: biz } = await supabase.from("businesses").select("id").eq("owner_id", ownerId).single<{ id: string }>();
    if (!biz) return;

    // O banco já cria os serviços da barbearia; para os outros ramos criamos aqui.
    if (seg.id !== "barbearia" && seg.services.length) {
      await supabase.from("services").insert(
        seg.services.map((s, i) => ({ business_id: biz.id, name: s.name, duration_min: s.duration, price_cents: null, sort: i + 1 })),
      );
    }

    if (seg.combos.length) {
      const { data: services } = await supabase.from("services").select("id, name").eq("business_id", biz.id).returns<{ id: string; name: string }[]>();
      const byName = new Map((services ?? []).map((s) => [s.name, s.id]));
      for (const c of seg.combos) {
        const ids = c.services.map((n) => byName.get(n)).filter((x): x is string => !!x);
        if (ids.length !== c.services.length) continue;
        const { data: combo } = await supabase.from("combos")
          .insert({ business_id: biz.id, name: c.services.join(" + "), duration_min: c.duration, price_cents: null })
          .select("id").single<{ id: string }>();
        if (combo) await supabase.from("combo_services").insert(ids.map((service_id) => ({ combo_id: combo.id, service_id })));
      }
    }

    if (Object.keys(seg.defaults).length) await supabase.from("businesses").update(seg.defaults).eq("id", biz.id);
    if (seg.id !== "barbearia") await supabase.from("businesses").update({ loyalty_reward: seg.ex.loyaltyReward }).eq("id", biz.id);
  } catch {
    // segue sem os exemplos
  }
}
