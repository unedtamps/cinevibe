import type { Metadata } from "next";
import { Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import { ClientProviders } from "./components/ClientProviders";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Cinevibe — Voice-Based Social Club for Cinephiles",
  description:
    "Join live voice discussions about your favorite films. Connect with cinephiles worldwide in real-time conversations about cinema, movies, and filmmaking.",
  keywords: [
    "cinema",
    "movies",
    "film discussion",
    "voice chat",
    "cinephiles",
    "movie community",
    "live film talks",
    "movie reviews",
    "film analysis",
    "cinema club",
  ],
  authors: [{ name: "Cinevibe" }],
  openGraph: {
    type: "website",
    title: "Cinevibe — Voice-Based Social Club for Cinephiles",
    description:
      "Join live voice discussions about your favorite films. Connect with cinephiles worldwide in real-time conversations about cinema, movies, and filmmaking.",
    images: ["https://images.unsplash.com/photo-1536440136628-849c177e76a1"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cinevibe — Voice-Based Social Club for Cinephiles",
    description:
      "Join live voice discussions about your favorite films. Connect with cinephiles worldwide in real-time conversations about cinema, movies, and filmmaking.",
    images: ["https://images.unsplash.com/photo-1536440136628-849c177e76a1"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${playfair.variable} ${inter.variable} antialiased`}>
        <a href="#main-content" className="skip-to-content">
          Skip to content
        </a>
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}
