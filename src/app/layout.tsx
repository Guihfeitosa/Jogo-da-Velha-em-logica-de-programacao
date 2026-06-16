import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Jogo da Velha — Lógica de Programação ao Vivo",
  description: "Jogo da velha interativo que mostra, em um painel lateral estilo terminal, os comandos e a lógica de programação sendo executados em tempo real a cada jogada.",
  keywords: ["jogo da velha", "lógica de programação", "aprendizado", "terminal", "algoritmo", "Next.js"],
  authors: [{ name: "Z.ai" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "Jogo da Velha — Lógica de Programação ao Vivo",
    description: "Veja a lógica de programação rodando em tempo real enquanto joga.",
    url: "https://chat.z.ai",
    siteName: "Z.ai",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Jogo da Velha — Lógica de Programação ao Vivo",
    description: "Veja a lógica de programação rodando em tempo real enquanto joga.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
