import type { Metadata, Viewport } from "next";
import { Newsreader, Noto_Serif_SC } from "next/font/google";
import "./globals.css";
import PWARegister from "@/components/PWARegister";

const latin = Newsreader({ subsets: ["latin", "latin-ext"], axes: ["opsz"], variable: "--font-latin", display: "swap" });
// Served in small unicode slices, so only the glyphs on screen are fetched.
const han = Noto_Serif_SC({ weight: ["500"], preload: false, variable: "--font-han", display: "swap" });

export const metadata: Metadata = {
  title: "FlexFlow",
  description: "A simple cross-platform planner for tasks and projects.",
  applicationName: "FlexFlow",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "FlexFlow",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/flexflow.svg?v=flexflow-1", type: "image/svg+xml" },
      {
        url: "/icon-192.png?v=flexflow-1",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/icon-512.png?v=flexflow-1",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/apple-touch-icon.png?v=flexflow-1",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e3e8e6" },
    { media: "(prefers-color-scheme: dark)", color: "#161a29" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className={`${latin.variable} ${han.variable}`}>
      <body>
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
