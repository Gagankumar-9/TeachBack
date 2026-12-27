import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const metadataBase = process.env.VERCEL_URL
  ? new URL(`https://${process.env.VERCEL_URL}`)
  : new URL("http://localhost:3000");

export const metadata: Metadata = {
  metadataBase,
  title: "TeachBack — Reverse AI Tutor & Misconception Engine",
  description:
    "ConstructEd 2026 interactive reverse-tutoring workspace and live prerequisite misconception diagnostic engine.",
  applicationName: "TeachBack",
  keywords: [
    "TeachBack",
    "ConstructEd 2026",
    "Reverse AI Tutor",
    "Misconception Engine",
    "Knowledge Graph",
    "Epistemic Isolation",
  ],
  openGraph: {
    title: "TeachBack — Reverse AI Tutor & Misconception Engine",
    description:
      "Expose and repair the Illusion of Competence by teaching an epistemically isolated AI apprentice.",
    type: "website",
  },
};

export interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)] antialiased">
        {children}
      </body>
    </html>
  );
}
