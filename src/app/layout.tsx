import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { IntroSplash } from "@/components/ui/intro-splash";
import "@/styles/globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Clutch — FirstGear Driving School ERP",
  description: "Driving school operations, scheduling, fleet, and billing for FirstGear.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`} lang="en">
      <body className="min-h-screen bg-[#F8F9FA] font-sans text-[15px] leading-relaxed text-[#111827] antialiased">
        <div aria-hidden="true" className="editorial-bg-layer">
          <div className="editorial-bg-dots" />
          <div className="editorial-bg-grid" />
        </div>
        <IntroSplash />
        <div className="editorial-app-shell">{children}</div>
      </body>
    </html>
  );
}
