import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, dateKey } from "@/lib/time";
import { ReviewForm } from "./ReviewForm";

export const metadata: Metadata = { title: "Avaliar atendimento", robots: { index: false } };

type Info = {
  business: string; slug: string; services: string; starts_at: string; timezone: string;
  professional: string | null; customer: string | null; google_url: string | null;
  can_review: boolean; rating: number | null; comment: string | null;
};

export default async function Page({ params }: PageProps<"/avaliar/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("review_info", { p_token: token });
  const info = data as Info | null;
  if (!info) notFound();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="text-2xl font-bold text-navy">{info.business}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {info.customer ? `${info.customer}, como` : "Como"} foi seu atendimento?
        </p>
        <p className="mt-2 text-sm text-slate-600">
          {info.services} · {dayLabel(dateKey(new Date(info.starts_at), info.timezone))}
          {info.professional && <> · com {info.professional}</>}
        </p>
      </header>
      {info.can_review ? (
        <ReviewForm token={token} initialRating={info.rating} initialComment={info.comment} businessName={info.business} />
      ) : (
        <p className="card text-center text-sm text-slate-600">Você poderá avaliar depois que o atendimento for concluído.</p>
      )}
    </main>
  );
}
