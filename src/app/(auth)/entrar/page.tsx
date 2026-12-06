import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: PageProps<"/entrar">) {
  const { erro } = await searchParams;
  return <LoginForm linkError={erro === "link"} />;
}
