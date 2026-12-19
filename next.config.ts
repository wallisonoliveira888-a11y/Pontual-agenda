import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Guarda por 30 s as telas já abertas: voltar para uma aba é instantâneo.
    // Qualquer ação que muda dados (salvar, concluir etc.) atualiza na hora.
    staleTimes: { dynamic: 30 },
    // Fotos de antes e depois: o aparelho reduz antes de enviar, mas duas fotos podem passar de 1 MB
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
