import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Pontual Agenda", template: "%s | Pontual Agenda" },
  description: "Agendamento online para barbearias, salões, estética, lash, estética automotiva e todo negócio com horário marcado.",
  applicationName: "Pontual Agenda",
  appleWebApp: { capable: true, title: "Pontual", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#14213D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
