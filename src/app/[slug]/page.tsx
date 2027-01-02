import type { Metadata } from "next";
import { stars, type PublicReviews } from "@/lib/reviews";
import Image from "next/image";
import Link from "next/link";
import { LegalLinks } from "@/components/LegalPage";
import { notFound } from "next/navigation";
import { getBusinessBySlug } from "./data";
import { PUBLIC_PROFESSIONAL_COLUMNS, type Combo, type Professional, type Service } from "@/lib/types";
import { dateKey } from "@/lib/time";
import { formatPhone, whatsappLink } from "@/lib/format";
import { BookingFlow } from "./BookingFlow";
import { businessHasModule, businessIsActive } from "@/lib/active";
import { getSegment } from "@/lib/segments";
import { galleryUrl } from "@/lib/gallery";
import type { GalleryPhoto } from "@/lib/types";
import { Gallery, type GalleryItem } from "./Gallery";

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { business } = await getBusinessBySlug(slug);
  if (!business) return { title: "Não encontrado" };
  return {
    title: { absolute: `${business.name} - Agende seu horário` },
    description: `Agende seu horário em ${business.name} em poucos cliques, sem baixar nada.`,
  };
}

export default async function Page({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const { supabase, business } = await getBusinessBySlug(slug);
  if (!business) notFound();

  const [{ data: services }, { data: combos }, { data: professionals }, active] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).eq("active", true).order("sort").order("created_at").returns<Service[]>(),
    supabase.from("combos").select("*, combo_services(service_id)").eq("business_id", business.id).eq("active", true).returns<Combo[]>(),
    supabase.from("professionals").select(PUBLIC_PROFESSIONAL_COLUMNS).eq("business_id", business.id).eq("active", true).order("sort").returns<Professional[]>(),
    businessIsActive(supabase, business.id),
  ]);
  const reviews = business.reviews_enabled && business.reviews_public
    ? ((await supabase.rpc("public_reviews", { p_slug: business.slug })).data as PublicReviews | null)
    : null;

  // Fotos de antes e depois (só se o dono ligou e o plano inclui)
  let gallery: GalleryItem[] = [];
  if (business.gallery_enabled && (await businessHasModule(business.id, "gallery"))) {
    const { data } = await supabase.from("gallery_photos").select("*").eq("business_id", business.id)
      .order("sort").order("created_at", { ascending: false }).limit(40).returns<GalleryPhoto[]>();
    gallery = (data ?? []).map((p) => ({ id: p.id, before: p.before_path ? galleryUrl(p.before_path) : null, after: galleryUrl(p.after_path), caption: p.caption }));
  }

  const profs = professionals ?? [];
  // Dias em que pelo menos um profissional trabalha (0 = domingo)
  const openWeekdays = [0, 1, 2, 3, 4, 5, 6].filter((d) => profs.some((p) => p.schedule?.[d]?.open));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6">
      <header className="mb-5 text-center">
        <h1 className="text-2xl font-bold text-navy">{business.name}</h1>
        {business.address && <p className="mt-1 text-sm text-slate-500">{business.address}</p>}
        {business.phone && (
          <a href={whatsappLink(business.phone)} target="_blank" className="mt-1 inline-block text-sm text-emerald-700 hover:underline">
            WhatsApp {formatPhone(business.phone)}
          </a>
        )}
        {business.about && <p className="mx-auto mt-3 max-w-md rounded-xl bg-white px-3 py-2 text-sm text-slate-600">{business.about}</p>}
        {reviews && (
          <details className="mx-auto mt-3 max-w-md text-sm">
            <summary className="cursor-pointer list-none text-slate-600">
              <span className="text-amber-500">{stars(reviews.average)}</span> <b>{String(reviews.average).replace(".", ",")}</b> ({reviews.count} avaliaç{reviews.count === 1 ? "ão" : "ões"})
              {reviews.latest.length > 0 && <span className="text-coral"> · ver comentários</span>}
            </summary>
            {reviews.latest.length > 0 && (
              <ul className="mt-2 space-y-2 text-left">
                {reviews.latest.map((r, i) => (
                  <li key={i} className="rounded-xl bg-white px-3 py-2">
                    <p><span className="text-amber-500">{stars(r.rating)}</span> <span className="font-medium">{r.name}</span></p>
                    <p className="text-slate-600">“{r.comment}”</p>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </header>

      {gallery.length > 0 && <Gallery items={gallery} />}

      {business.booking_mode === "off" || !active ? (
        <div className="card text-center">
          <p className="font-semibold text-navy">Os horários são marcados direto com a gente.</p>
          <p className="mt-1 text-sm text-slate-500">Chame no WhatsApp para agendar.</p>
          {business.phone && (
            <a href={whatsappLink(business.phone, "Olá! Quero marcar um horário.")} target="_blank" className="btn-primary mt-4">Chamar no WhatsApp</a>
          )}
        </div>
      ) : (services ?? []).length === 0 || profs.length === 0 ? (
        <div className="card text-center text-slate-500">A agenda ainda está sendo preparada. Volte em breve!</div>
      ) : (
        <BookingFlow
          slug={business.slug}
          businessName={business.name}
          businessPhone={business.phone}
          timezone={business.timezone}
          mode={business.booking_mode}
          services={services ?? []}
          combos={combos ?? []}
          professionals={business.allow_choose_professional ? profs.map((p) => ({ id: p.id, name: p.name, weekdays: [0, 1, 2, 3, 4, 5, 6].filter((d) => p.schedule?.[d]?.open) })) : []}
          openWeekdays={openWeekdays}
          today={dateKey(new Date(), business.timezone)}
          maxDays={business.max_advance_days}
          extra={getSegment(business.business_type).bookingExtra ?? null}
          homeMode={business.home_service_mode ?? "off"}
          businessAddress={business.address}
        />
      )}

      <footer className="mt-auto pt-10 text-center">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          Agenda por <Image src="/brand/logo-horizontal.svg" alt="Pontual Agenda" width={90} height={21} className="opacity-60" />
        </Link>
        <LegalLinks className="mt-2" />
      </footer>
    </main>
  );
}
