import withStylex from "@stylexswc/nextjs-plugin/turbopack";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

// Compiles stylex.create() calls with StyleX's Rust compiler, so Next.js keeps SWC.
// The CSS itself is collected by the PostCSS plugin (postcss.config.mjs).
export default withStylex({ rsOptions: { dev: process.env.NODE_ENV === "development" } })(
  nextConfig,
);
