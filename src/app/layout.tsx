import type { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Clutch — FirstGear Driving School ERP",
  description: "Driving school operations, scheduling, fleet, and billing for FirstGear.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-sm text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
