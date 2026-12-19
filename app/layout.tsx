import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import LegalFooter from "@/app/components/LegalFooter";
import PwaInstallProvider from "@/app/components/PwaInstallProvider";
import SessionTimeoutGuard from "@/app/components/SessionTimeoutGuard";
import WorkspaceChrome from "@/app/components/WorkspaceChrome";
import { appearanceScript } from "@/lib/appearance";

import "./globals.css";
import "./appearance-motion.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "OASIS",
  applicationName: "OASIS",
  description: "Observe. Understand. Support.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "OASIS",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#093076",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <PwaInstallProvider>
          <SessionTimeoutGuard />
          <WorkspaceChrome />
          <div className="flex-1">{children}</div>
          <LegalFooter />
        </PwaInstallProvider>
      </body>
    </html>
  );
}
