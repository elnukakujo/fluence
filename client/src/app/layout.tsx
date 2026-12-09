import type { Metadata } from "next";
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import NavBar from "@/components/layout/navBar";
import PageTrail from "@/components/layout/pageTrail";
import { getCurrentUserId } from "@/utils/user_cookie";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Fluence",
  description: "A personal knowledge base for language study.",
  icons: { icon: "/fluence-mark.svg" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const currentUserId = await getCurrentUserId();
  const locale = await getLocale();
  const theme = (await cookies()).get("theme")?.value;      // set from Settings -> What I see; absent = follow the system

  return (
    <html lang={locale} data-theme={theme === "light" || theme === "dark" ? theme : undefined}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} antialiased ${currentUserId ? "max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))]" : ""}`}
      >
        <NextIntlClientProvider>
          <NavBar currentUserId={currentUserId} />
          {currentUserId && <PageTrail />}
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
