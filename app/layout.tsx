import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

// Sofia Sans (licence OFL, voir app/fonts/OFL.txt), servie par le hub : aucun appel externe.
const texte = localFont({
  src: "./fonts/sofia-sans.woff2",
  weight: "1 1000",
  variable: "--font-texte",
});
const titre = localFont({
  src: "./fonts/sofia-sans-extra-condensed.woff2",
  weight: "1 1000",
  variable: "--font-titre",
});

export const metadata: Metadata = {
  title: { default: "Netflop", template: "%s · Netflop" },
  description: "Ton hub de streaming privé",
  applicationName: "Netflop",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Netflop", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#10211c",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${texte.variable} ${titre.variable}`}>
      <body>{children}</body>
    </html>
  );
}
