import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "C.A.R",
  description: "Call And Response — open-source quiz platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
