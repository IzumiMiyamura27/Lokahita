import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Space_Grotesk } from "next/font/google";
import "@designcodeio/threeui/style.css";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import RagChatbotOverlay from "@/components/RagChatbotOverlay";
import Providers from "@/components/providers";
import { I18nProvider } from "@/components/I18nProvider";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  style: ["normal", "italic"],
  axes: ["opsz"],
});

const space = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://lokahita.in"),
  applicationName: "Lokahita",
  title: {
    default: "Lokahita | Verified Giving With Proof",
    template: "%s | Lokahita",
  },
  description:
    "Discover reviewed NGO needs, donate securely, keep payment receipts and follow contributions through proof-backed closure.",
  keywords: ["NGO needs", "donations India", "payment receipt", "volunteer matching", "social impact"],
  authors: [{ name: "Lokahita Foundation" }],
  creator: "Lokahita Foundation",
  publisher: "Lokahita Foundation",
  category: "Social impact",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: "/icon.svg",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Lokahita",
    title: "Lokahita | Verified Giving With Proof",
    description: "Reviewed NGO needs, secure donations, payment receipts and proof-backed closure.",
    url: "/",
  },
  twitter: {
    card: "summary",
    title: "Lokahita | Verified Giving With Proof",
    description: "Reviewed NGO needs, secure donations, payment receipts and proof-backed closure.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${space.variable}`} suppressHydrationWarning>
      <body className="bg-paper text-ink antialiased grain">
        <Providers>
          <I18nProvider>
            <Nav />
            <main>{children}</main>
            <Footer />
            <RagChatbotOverlay />
          </I18nProvider>
        </Providers>
      </body>
    </html>
  );
}
