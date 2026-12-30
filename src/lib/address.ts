// Endereço do cliente no atendimento a domicílio.

export const ADDRESS_MAX = 200;
const ADDRESS_MIN = 8;

/** Endereço sem espaços sobrando, ou null se estiver curto demais para achar o lugar. */
export function cleanAddress(value: string | null | undefined): string | null {
  const v = (value ?? "").replace(/\s+/g, " ").trim().slice(0, ADDRESS_MAX);
  return v.length < ADDRESS_MIN ? null : v;
}

/** Abre o endereço no Google Maps (no celular, abre o aplicativo). */
export function mapsLink(address: string): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: address })}`;
}
