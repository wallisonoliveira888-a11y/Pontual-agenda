// Ramos de negócio que o Pontual atende. O dono escolhe no cadastro (e pode trocar em Ajustes).
// Cada ramo traz serviços de exemplo (preço em branco), combinações, exemplos nos textos das telas
// e alguns ajustes iniciais de agenda. Tudo continua editável pelo dono depois.

export type SegmentId = "barbearia" | "salao" | "lash" | "estetica" | "automotivo" | "outro";

export type Segment = {
  id: SegmentId;
  label: string;
  /** Exemplo de nome no cadastro */
  namePlaceholder: string;
  /** Serviços de exemplo criados no cadastro (minutos) */
  services: { name: string; duration: number }[];
  /** Combinações de exemplo (nomes dos serviços acima) */
  combos: { services: string[]; duration: number }[];
  /** Ajustes iniciais da agenda */
  defaults: { buffer_minutes?: number; slot_step_minutes?: number };
  /** Pergunta a mais no link de agendamento (ex.: veículo e placa no automotivo) */
  bookingExtra?: { label: string; placeholder: string; notePrefix: string };
  /** Exemplos usados nos textos das telas */
  ex: {
    service: string;
    combo: string;
    notes: string;
    customerNotesLabel: string;
    customerNotes: string;
    product: string;
    productSale: string;
    pack: string;
    plan: string;
    loyaltyReward: string;
    sampleService: string;
    sampleBusiness: string;
  };
};

export const SEGMENTS: Segment[] = [
  {
    id: "barbearia",
    label: "Barbearia",
    namePlaceholder: "Ex.: Barbearia do João",
    // Os mesmos que o banco já cria no cadastro (create_business)
    services: [
      { name: "Corte", duration: 30 },
      { name: "Barba", duration: 30 },
      { name: "Pezinho", duration: 15 },
      { name: "Sobrancelha", duration: 15 },
    ],
    combos: [{ services: ["Corte", "Barba"], duration: 45 }],
    defaults: {},
    ex: {
      service: "Corte infantil",
      combo: "Corte + Barba em 45 min",
      notes: "prefere máquina 2 nas laterais",
      customerNotesLabel: "como gosta do corte",
      customerNotes: "máquina 2 na lateral, tesoura em cima, não gosta de conversa",
      product: "Pomada modeladora, Óleo para barba",
      productSale: "pomada, shampoo",
      pack: "4 cortes",
      plan: "Clube do Corte",
      loyaltyReward: "Um corte grátis",
      sampleService: "Corte + Barba",
      sampleBusiness: "Sua barbearia",
    },
  },
  {
    id: "salao",
    label: "Salão de beleza / Cabeleireira",
    namePlaceholder: "Ex.: Studio Ana Cabelos",
    services: [
      { name: "Corte feminino", duration: 60 },
      { name: "Escova", duration: 45 },
      { name: "Hidratação", duration: 45 },
      { name: "Coloração", duration: 120 },
      { name: "Progressiva", duration: 180 },
      { name: "Manicure", duration: 45 },
      { name: "Pedicure", duration: 45 },
    ],
    combos: [
      { services: ["Manicure", "Pedicure"], duration: 80 },
      { services: ["Hidratação", "Escova"], duration: 80 },
    ],
    defaults: {},
    ex: {
      service: "Corte infantil",
      combo: "Manicure + Pedicure em 80 min",
      notes: "quer repetir a cor da última vez",
      customerNotesLabel: "fórmula da cor, como gosta do corte",
      customerNotes: "coloração 7.1 com 20 vol, franja curta, cabelo sensível",
      product: "Shampoo, Máscara de hidratação, Esmalte",
      productSale: "shampoo, máscara",
      pack: "4 escovas",
      plan: "Plano Unhas Mensal",
      loyaltyReward: "Uma escova grátis",
      sampleService: "Corte + Escova",
      sampleBusiness: "Seu salão",
    },
  },
  {
    id: "lash",
    label: "Lash design / Sobrancelha",
    namePlaceholder: "Ex.: Bia Lash Studio",
    services: [
      { name: "Extensão de cílios fio a fio", duration: 120 },
      { name: "Volume brasileiro", duration: 150 },
      { name: "Manutenção de cílios", duration: 90 },
      { name: "Lash lifting", duration: 60 },
      { name: "Design de sobrancelha", duration: 30 },
      { name: "Design com henna", duration: 45 },
      { name: "Brow lamination", duration: 60 },
    ],
    combos: [{ services: ["Lash lifting", "Design de sobrancelha"], duration: 80 }],
    defaults: {},
    ex: {
      service: "Remoção de cílios",
      combo: "Lash lifting + Design de sobrancelha em 80 min",
      notes: "manutenção, curvatura C, 11 mm",
      customerNotesLabel: "mapping, curvatura, alergias",
      customerNotes: "curvatura C, 10 a 12 mm, olhos sensíveis à cola",
      product: "Cola para cílios, Fios 0,07, Henna",
      productSale: "sérum de cílios, escovinha",
      pack: "4 manutenções",
      plan: "Plano Cílios Sempre em Dia",
      loyaltyReward: "Uma manutenção grátis",
      sampleService: "Manutenção de cílios",
      sampleBusiness: "Seu studio",
    },
  },
  {
    id: "estetica",
    label: "Estética facial e corporal",
    namePlaceholder: "Ex.: Clínica Bem Estar",
    services: [
      { name: "Limpeza de pele", duration: 60 },
      { name: "Drenagem linfática", duration: 60 },
      { name: "Massagem relaxante", duration: 60 },
      { name: "Peeling", duration: 45 },
      { name: "Microagulhamento", duration: 60 },
      { name: "Depilação", duration: 30 },
    ],
    combos: [{ services: ["Limpeza de pele", "Peeling"], duration: 90 }],
    defaults: { buffer_minutes: 10 },
    ex: {
      service: "Massagem modeladora",
      combo: "Limpeza de pele + Peeling em 90 min",
      notes: "sessão 3 de 10 da drenagem",
      customerNotesLabel: "alergias, tipo de pele, sessões",
      customerNotes: "pele oleosa, alergia a ácido salicílico, pacote de 10 sessões",
      product: "Sérum, Protetor solar, Óleo de massagem",
      productSale: "protetor solar, sérum",
      pack: "10 sessões de drenagem",
      plan: "Plano Pele Mensal",
      loyaltyReward: "Uma limpeza de pele grátis",
      sampleService: "Limpeza de pele",
      sampleBusiness: "Sua clínica",
    },
  },
  {
    id: "automotivo",
    label: "Estética automotiva / Lava-car",
    namePlaceholder: "Ex.: Brilho Car Estética Automotiva",
    services: [
      { name: "Lavagem simples", duration: 40 },
      { name: "Lavagem completa", duration: 90 },
      { name: "Enceramento", duration: 60 },
      { name: "Higienização interna", duration: 180 },
      { name: "Polimento", duration: 240 },
      { name: "Vitrificação", duration: 360 },
    ],
    combos: [{ services: ["Lavagem completa", "Enceramento"], duration: 140 }],
    defaults: { buffer_minutes: 10, slot_step_minutes: 30 },
    bookingExtra: { label: "Veículo e placa", placeholder: "Ex.: Onix prata, ABC1D23", notePrefix: "Veículo" },
    ex: {
      service: "Lavagem de motor",
      combo: "Lavagem completa + Enceramento em 140 min",
      notes: "Onix prata ABC1D23, banco com mancha",
      customerNotesLabel: "veículos, placas, preferências",
      customerNotes: "Onix prata ABC1D23 e Hilux preta XYZ9A87, não usar pretinho no painel",
      product: "Shampoo automotivo, Cera, Pretinho",
      productSale: "cheirinho, cera",
      pack: "4 lavagens completas",
      plan: "Clube da Lavagem",
      loyaltyReward: "Uma lavagem simples grátis",
      sampleService: "Lavagem completa",
      sampleBusiness: "Sua estética automotiva",
    },
  },
  {
    id: "outro",
    label: "Outro (qualquer horário marcado)",
    namePlaceholder: "Ex.: Studio da Carla",
    services: [],
    combos: [],
    defaults: {},
    ex: {
      service: "Atendimento de 1 hora",
      combo: "Serviço A + Serviço B em 45 min",
      notes: "cliente pediu para chegar 10 min antes",
      customerNotesLabel: "preferências",
      customerNotes: "prefere horários de manhã",
      product: "Produto A, Produto B",
      productSale: "produtos",
      pack: "4 sessões",
      plan: "Plano Mensal",
      loyaltyReward: "Um atendimento grátis",
      sampleService: "Atendimento",
      sampleBusiness: "Seu negócio",
    },
  },
];

export function getSegment(type: string | null | undefined): Segment {
  return SEGMENTS.find((s) => s.id === type) ?? SEGMENTS[0];
}

export function isSegmentId(v: string): v is SegmentId {
  return SEGMENTS.some((s) => s.id === v);
}
