// Collects the atomic CSS from every stylex.create() call into globals.css, where `@stylex;` stands.
export default {
  plugins: {
    "@stylexswc/postcss-plugin": {
      include: ["src/app/**/*.{ts,tsx}"],
      rsOptions: { dev: process.env.NODE_ENV === "development" },
    },
  },
};
