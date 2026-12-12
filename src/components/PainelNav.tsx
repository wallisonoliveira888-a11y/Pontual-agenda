"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/painel", label: "Agenda" },
  { href: "/painel/caixa", label: "Caixa" },
  { href: "/painel/clientes", label: "Clientes" },
  { href: "/painel/fixos", label: "Fixos" },
  { href: "/painel/servicos", label: "Serviços" },
  { href: "/painel/equipe", label: "Equipe" },
  { href: "/painel/ajustes", label: "Ajustes" },
  { href: "/painel/assinatura", label: "Plano" },
];

export function PainelNav() {
  const path = usePathname();
  return (
    <nav className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-2">
      {ITEMS.map((item) => {
        const active = item.href === "/painel"
          ? path === "/painel" || path === "/painel/novo" || path === "/painel/finalizar"
          : item.href === "/painel/caixa"
            ? ["/painel/caixa", "/painel/despesas", "/painel/comissoes"].some((p) => path.startsWith(p))
            : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${
              active ? "border-coral text-white" : "border-transparent text-white/60 hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
