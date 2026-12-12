export function reviewRequestText(customerName: string, businessName: string, link: string) {
  const first = customerName.trim().split(/\s+/)[0] ?? "";
  return `Olá${first ? `, ${first}` : ""}! Obrigado pela visita na ${businessName}. 😊\nComo foi seu atendimento? Leva só 10 segundos para avaliar:\n${link}`;
}

export function stars(n: number) {
  const r = Math.round(n);
  return "★".repeat(r) + "☆".repeat(5 - r);
}

export type PublicReviews = {
  average: number;
  count: number;
  latest: { rating: number; comment: string; name: string; created_at: string }[];
};
