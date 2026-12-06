import Image from "next/image";
import Link from "next/link";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-10">
      <Link href="/" className="mb-8">
        <Image src="/brand/logo-horizontal.svg" alt="Pontual Agenda" width={180} height={42} priority />
      </Link>
      <div className="card w-full max-w-sm p-6">
        <h1 className="mb-5 text-xl font-bold text-navy">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function FormMessage({ state }: { state?: { error?: string; message?: string } }) {
  if (!state) return null;
  if (state.error)
    return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>;
  if (state.message)
    return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p>;
  return null;
}
