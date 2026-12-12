import Link from "next/link";

export function StockOff() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Estoque</h1>
      <p className="card text-sm text-slate-600">
        O controle de estoque e a venda de produtos estão desligados. Para usar, ligue em <Link href="/painel/ajustes" className="font-semibold text-coral">Ajustes</Link>.
      </p>
    </div>
  );
}
