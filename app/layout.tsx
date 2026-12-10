import type { Metadata, Viewport } from "next";
import "./globals.css";
import PWARegister from "@/components/PWARegister";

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
  themeColor: "#0f172a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
