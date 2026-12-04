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
  title: "Domino",
  description: "Fraud signals for construction materials invoices, before a lender funds them or an insurer pays out on them",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-motion="full" plays the animations even when the system asks for
    // reduced motion, because the pitch is presented from a Mac with that
    // setting on. Remove the attribute to respect the setting again.
    <html
      lang="en"
      data-motion="full"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
