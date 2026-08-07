import type { Metadata } from "next";
import "./globals.css";
import CustomCursor from "@/components/ui/CustomCursor";

export const metadata: Metadata = {
  title: "GToG - Go with Grove Ticket",
  description: "Global Event Ticketing Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="cursor-none">
      <body className="bg-[#0A0D14] text-slate-100 antialiased select-none cursor-none">
        {/* Global Circle Cursor with Ripple Animation */}
        <CustomCursor />
        {children}
      </body>
    </html>
  );
}