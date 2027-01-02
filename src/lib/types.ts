export type DaySchedule = {
  open: boolean;
  start?: string;
  end?: string;
  break_start?: string;
  break_end?: string;
};
export type Schedule = Record<string, DaySchedule>;

export type HomeServiceMode = "off" | "only" | "both";

export type Business = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  business_type: string;
  phone: string | null;
  address: string | null;
  about: string | null;
  timezone: string;
  booking_mode: "auto" | "approval" | "off";
  allow_choose_professional: boolean;
  min_advance_minutes: number;
  max_advance_days: number;
  buffer_minutes: number;
  slot_step_minutes: number;
  ask_payment: boolean;
  pending_days_mode: "off" | "warn" | "lock";
  cash_closing_enabled: boolean;
  expenses_enabled: boolean;
  // Confirmação pelo WhatsApp (migração 007; podem faltar se o banco ainda não foi atualizado)
  whatsapp_confirm_enabled?: boolean;
  whatsapp_confirm_text?: string | null;
  // Comissão por profissional (migração 010)
  commissions_enabled?: boolean;
  // Estoque e ficha de consumo (migração 011)
  stock_enabled?: boolean;
  // Venda de produtos (migração 012)
  sales_enabled?: boolean;
  // Programa de fidelidade (migração 013)
  loyalty_enabled?: boolean;
  loyalty_goal?: number;
  loyalty_reward?: string;
  loyalty_min_cents?: number;
  loyalty_since?: string | null;
  // Avaliação pós-atendimento (migração 014)
  reviews_enabled?: boolean;
  reviews_public?: boolean;
  google_review_url?: string | null;
  // Pacotes e planos mensais (migração 015)
  packages_enabled?: boolean;
  // Lembretes pelo WhatsApp (migração 017)
  reminder_enabled?: boolean;
  reminder_minutes?: number[];
  reminder_text?: string | null;
  return_enabled?: boolean;
  return_days?: number;
  return_text?: string | null;
  // Fotos de antes e depois no link (migração 016)
  gallery_enabled?: boolean;
  // Pix antecipado para quem faltou (migração 019; as regras ficam em prepay_rules, que não é pública)
  prepay_enabled?: boolean;
  // Atendimento a domicílio (migração 020): desligado, só a domicílio, ou o cliente escolhe
  home_service_mode?: HomeServiceMode;
};

export type GalleryPhoto = {
  id: string;
  business_id: string;
  before_path: string | null;
  after_path: string;
  caption: string | null;
  sort: number;
  created_at: string;
};

export type Professional = {
  id: string;
  business_id: string;
  name: string;
  active: boolean;
  sort: number;
  schedule: Schedule;
  // Comissão (migração 010; não aparece no link público)
  commission_percent?: number;
  product_commission_percent?: number;
};

/** Colunas do profissional que o link público pode ler (sem comissão). */
export const PUBLIC_PROFESSIONAL_COLUMNS = "id, business_id, name, active, sort, schedule";

export type Service = {
  id: string;
  business_id: string;
  name: string;
  duration_min: number;
  price_cents: number | null;
  active: boolean;
  sort: number;
};

export type Combo = {
  id: string;
  business_id: string;
  name: string;
  duration_min: number;
  price_cents: number | null;
  active: boolean;
  combo_services: { service_id: string }[];
};

export type Busy = { professional_id: string; starts_at: string; ends_at: string };
