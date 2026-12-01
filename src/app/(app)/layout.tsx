import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import FooterGate from "@/components/FooterGate";
import { getCurrentUser } from "@/lib/auth";
import { Providers } from "../providers";
import "../globals.css";

export const metadata: Metadata = {
  title: "AniSync",
  description: "Keep your MyAnimeList, AniList and Shikimori lists in sync",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#161616",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await getMessages();
  const user = await getCurrentUser();

  return (
    <html
      lang={locale}
      className={`dark ${GeistSans.variable} ${GeistMono.variable} h-full scroll-pb-[calc(4rem+env(safe-area-inset-bottom))] antialiased md:scroll-pb-0`}
    >
      <body className="relative min-h-full flex flex-col overflow-x-clip bg-background text-foreground">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>
            <Nav user={user ? { displayName: user.displayName, email: user.email, isAdmin: user.isAdmin } : null} />
            <div className={`flex flex-1 flex-col ${user ? "md:pl-60" : ""}`}>
              <main className="mx-auto w-full max-w-6xl flex-1 min-h-screen min-h-dvh px-4 pt-6 pb-6 md:min-h-0">{children}</main>
              <FooterGate>
                <Footer withTabs={!!user} />
              </FooterGate>
            </div>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
