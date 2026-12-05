import type { Metadata } from "next";
import { Space_Grotesk, Syne, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["300", "400", "500", "600"],
});

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["300", "400", "500"],
});

export const metadata: Metadata = {
  title: "AETHER AI — Sovereign Private Intelligence",
  description:
    "Custom decoder-only Transformers, hybrid pgvector retrieval, persistent contextual memory, and autonomous multi-agent orchestration.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${syne.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="bg-[#030208] font-sans text-[#F4F7FB] antialiased selection:bg-[#00FFA3] selection:text-[#030208]">
        {children}
      </body>
    </html>
  );
}