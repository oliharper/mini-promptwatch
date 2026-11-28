import * as stylex from "@stylexjs/stylex";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Promptwatch",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body {...stylex.props(styles.body)}>{children}</body>
    </html>
  );
}

const styles = stylex.create({
  body: {
    maxWidth: 720,
    marginInline: "auto",
    padding: 24,
    fontFamily: "system-ui, sans-serif",
    lineHeight: 1.5,
    color: "#1a1a1a",
    backgroundColor: "white",
  },
});
