import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center">
      <h1 className="text-2xl font-bold text-navy">Página não encontrada</h1>
      <p className="text-slate-500">Confira se o link está certinho.</p>
      <Link href="/" className="btn-primary mt-2">Ir para o início</Link>
    </main>
  );
}
