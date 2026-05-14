import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Rajdhani, Share_Tech_Mono } from "next/font/google";

import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { AppProvider } from "@/context/AppContext";
import { PersistentNav } from "@/components/layout/PersistentNav";

import "./globals.css";

const bebasNeue = Bebas_Neue({
  subsets: ["latin"],
  variable: "--font-bebas-neue",
  weight: "400",
  display: "swap",
});

const rajdhani = Rajdhani({
  subsets: ["latin"],
  variable: "--font-rajdhani",
  weight: ["600", "700"],
  display: "swap",
});

const shareTechMono = Share_Tech_Mono({
  subsets: ["latin"],
  variable: "--font-share-tech-mono",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NEXORA — Your AI Behavioral Operating System",
    template: "%s — NEXORA",
  },
  description:
    "AI-powered daily discipline tracker with behavioral insights, coaching, and structured execution.",
  applicationName: "NEXORA",
  authors: [{ name: "Sanvi" }],
  metadataBase: new URL("http://localhost:3000"),
  openGraph: {
    title: "NEXORA",
    description: "Your AI Behavioral Operating System",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#06000F",
  colorScheme: "dark light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bebasNeue.variable} ${rajdhani.variable} ${shareTechMono.variable} nexora-dark`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-bg text-txt2 antialiased">
        <a className="nexora-skip-link" href="#main-content">
          Skip to main content
        </a>
        <AuthProvider>
          <ThemeProvider>
            <AppProvider>
              <div className="relative flex min-h-screen flex-col">
                <PersistentNav />
                <div className="flex flex-1 flex-col pt-14 pb-20">{children}</div>
              </div>
            </AppProvider>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
