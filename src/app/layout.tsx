import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Promptwatch",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="mx-auto max-w-3xl bg-white p-6 text-neutral-900">{children}</body>
    </html>
  );
}
