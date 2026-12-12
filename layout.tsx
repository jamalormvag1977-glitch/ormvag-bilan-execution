import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bilan d'exécution 2020–2025 | Budget d'investissement",
  description:
    "Application d'analyse de la situation d'exécution du budget d'investissement 2020–2025 par année : programmes, projets, rubriques, engagements, prestataires et entités.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
