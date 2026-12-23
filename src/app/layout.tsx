import type { Metadata, Viewport } from "next";
import { Anton_SC, Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const anton = Anton_SC({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
});
const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  preload: false,
});

export const metadata: Metadata = {
  title: { default: "Atrium", template: "%s · Atrium" },
  description: "Children's church records for Citizens of Light Church",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${anton.variable} ${playfair.variable} antialiased`}
    >
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
