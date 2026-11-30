import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Walt Whitman",
  description: "Walt Whitman Quote - Bento Box Material You UI",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full overflow-hidden`}>
      <body className="h-full w-full overflow-hidden font-sans antialiased bg-[#1b1b1f] text-[#e3e2e6] select-none">
        {children}
      </body>
    </html>
  );
}
