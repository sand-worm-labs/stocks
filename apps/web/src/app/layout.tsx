import "@/styles/tailwind.css";

import type { Metadata } from "next";
import { CookieBanner } from "@/components/CookieBanner/CookieBanner";
import { Providers } from "@/components/Providers/Providers";
import { DynamicProviders } from "@/components/scaffold-eth/DynamicProviders";
import { baseFont, preloadedFontPaths } from "@/config/fonts";

export const metadata: Metadata = {
  title: { default: "Sandworm Stocks", template: "%s · Sandworm Stocks" },
  description:
    "Tell an AI agent your investing goals. Get a researched, sourced strategy of tokenized stocks, and trade it onchain once you approve.",
  icons: { icon: "/logo.svg" },
  // Link previews need a full address for the image
  metadataBase: new URL("https://stocks.sandwormlab.xyz"),
  openGraph: {
    siteName: "Sandworm",
    title: "Sandworm Stocks",
    type: "website",
    images: [
      { url: "/og-thumbnail.png", width: 1200, height: 630, alt: "Sandworm" },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {preloadedFontPaths.map(href => (
          <link
            key={href}
            rel="preload"
            href={href}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
      </head>
      {/* Browser extensions add attributes to body before React loads. This
          ignores body's own attributes only, not mismatches inside it. */}
      <body
        className={`${baseFont.className} bg-page-surface text-ink-100`}
        suppressHydrationWarning
      >
        <Providers>
          <DynamicProviders>{children}</DynamicProviders>
          <CookieBanner />
        </Providers>
      </body>
    </html>
  );
}
