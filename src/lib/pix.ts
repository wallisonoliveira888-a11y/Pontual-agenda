// Pix antecipado (para quem faltou): o dinheiro vai direto para a chave do dono, o Pontual não recebe nada.

export type PixKeyType = "cpf" | "cnpj" | "telefone" | "email" | "aleatoria";

export const PIX_KEY_TYPES: { value: PixKeyType; label: string; placeholder: string }[] = [
  { value: "telefone", label: "Celular", placeholder: "(41) 99999-9999" },
  { value: "cpf", label: "CPF", placeholder: "000.000.000-00" },
  { value: "email", label: "E-mail", placeholder: "voce@email.com" },
  { value: "aleatoria", label: "Chave aleatória", placeholder: "Cole a chave copiada do banco" },
  { value: "cnpj", label: "CNPJ", placeholder: "00.000.000/0000-00" },
];

/** Regras que o dono escolhe em Ajustes (tabela prepay_rules, migração 019). */
export type PrepayRules = {
  fault_limit: number;
  charge_mode: "fixed" | "percent";
  amount_cents: number;
  percent: number;
  hold_minutes: number;
  reset_after_visit: boolean;
  key_type: PixKeyType;
  pix_key: string;
  holder_name: string;
  note: string | null;
};

/** Situação da reserva que espera o Pix (resposta de public_prepay). */
export type Prepay = {
  id: string;
  business_id: string;
  status: "pending" | "confirmed" | "done" | "no_show" | "cancelled";
  prepay_status: "awaiting" | "informed" | "received" | "waived" | "expired";
  cents: number | null;
  due_at: string;
  starts_at: string;
  ends_at: string;
  services: string;
  price_cents: number | null;
  professional: string;
  pix: { key_type: PixKeyType; key: string; holder: string; note: string | null } | null;
};

function validCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const digit = (n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i);
    return ((sum * 10) % 11) % 10;
  };
  return digit(9) === Number(d[9]) && digit(10) === Number(d[10]);
}

/** Deixa a chave no formato que o Pix usa. Devolve null se não for válida para o tipo escolhido. */
export function normalizePixKey(type: PixKeyType, input: string): string | null {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, "");
  switch (type) {
    case "cpf":
      return validCpf(digits) ? digits : null;
    case "cnpj": {
      const cnpj = raw.replace(/[.\-/\s]/g, "").toUpperCase(); // o CNPJ novo pode ter letras
      return /^[A-Z0-9]{12}\d{2}$/.test(cnpj) ? cnpj : null;
    }
    case "telefone": {
      const local = digits.length === 13 && digits.startsWith("55") ? digits.slice(2) : digits;
      return /^[1-9]\d9\d{8}$/.test(local) ? `+55${local}` : null;
    }
    case "email": {
      const email = raw.toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 77 ? email : null;
    }
    case "aleatoria": {
      const key = raw.toLowerCase();
      return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key) ? key : null;
    }
    default:
      return null;
  }
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

function crc16(text: string): string {
  let crc = 0xffff;
  for (const ch of text) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** "Pix copia e cola" com o valor já preenchido (sem valor, o cliente digita no banco). */
export function pixCopyPaste(input: { key: string; holder: string; cents: number | null }): string {
  const name = input.holder.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, 25).trim() || "RECEBEDOR";
  const payload =
    field("00", "01") +
    field("26", field("00", "br.gov.bcb.pix") + field("01", input.key)) +
    field("52", "0000") +
    field("53", "986") +
    (input.cents ? field("54", (input.cents / 100).toFixed(2)) : "") +
    field("58", "BR") +
    field("59", name) +
    field("60", "BRASIL") +
    field("62", field("05", "***")) +
    "6304";
  return payload + crc16(payload);
}
