// Aparece na hora ao tocar em outra aba, enquanto os dados chegam.
export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Carregando">
      <div className="h-7 w-40 rounded-lg bg-slate-200" />
      <div className="card space-y-3">
        <div className="h-4 w-3/4 rounded bg-slate-200" />
        <div className="h-4 w-1/2 rounded bg-slate-200" />
      </div>
      <div className="card space-y-3">
        <div className="h-4 w-2/3 rounded bg-slate-200" />
        <div className="h-4 w-1/3 rounded bg-slate-200" />
      </div>
      <div className="card space-y-3">
        <div className="h-4 w-3/5 rounded bg-slate-200" />
        <div className="h-4 w-2/5 rounded bg-slate-200" />
      </div>
    </div>
  );
}
