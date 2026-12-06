import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pontual Agenda",
    short_name: "Pontual",
    description: "Agenda da sua barbearia ou salão no celular.",
    start_url: "/painel",
    display: "standalone",
    background_color: "#F6F7FB",
    theme_color: "#14213D",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
