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

export type NavModules = { stock?: boolean; reviews?: boolean; packages?: boolean; gallery?: boolean; reminders?: boolean };

export function PainelNav({ modules = {} }: { modules?: NavModules }) {
  const path = usePathname();
  const items = ITEMS.flatMap((item) => {
    if (item.href === "/painel/servicos") {
      return [
        item,
        ...(modules.stock ? [{ href: "/painel/estoque", label: "Estoque" }] : []),
        ...(modules.gallery ? [{ href: "/painel/galeria", label: "Fotos" }] : []),
      ];
    }
    if (item.href === "/painel/clientes") {
      return [
        item,
        ...(modules.reminders ? [{ href: "/painel/lembretes", label: "Lembretes" }] : []),
        ...(modules.packages ? [{ href: "/painel/pacotes", label: "Pacotes" }] : []),
        ...(modules.reviews ? [{ href: "/painel/avaliacoes", label: "Avaliações" }] : []),
      ];
    }
    return [item];
  });
  return (
    <nav className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-2">
      {items.map((item) => {
        const active = item.href === "/painel"
          ? path === "/painel" || path === "/painel/novo" || path === "/painel/finalizar"
          : item.href === "/painel/caixa"
            ? ["/painel/caixa", "/painel/despesas", "/painel/comissoes", "/painel/relatorios"].some((p) => path.startsWith(p))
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
