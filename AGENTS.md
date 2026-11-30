# Rules for coding agents

- Write code that explains itself through names and structure. Add no comments that describe code or restate a decision. A comment is only for a quirk the code cannot be changed to make obvious.
- Record decisions and trade-offs in [docs/decisions.md](docs/decisions.md), once. Not in comments, and not in README prose that restates the code.
- Keep `README.md` short enough to skim: what the app does, results, how to run it, and only the key decisions, one line each. Detail belongs in `docs/decisions.md`.
- Write Tailwind classes in the file that renders them. Share a look as a component, not as a class string. Use whole steps of the scale only. `lint/tailwind.js` enforces both.
- Take types from where the data is defined: Drizzle schema, Zod schema, or a type the owning module exports next to its function. No `as`, `!` or `any`: parse outside data with Zod, prove a type with a type guard. `lint/types.js` enforces it.
- Catch an error only where it can be handled. No defensive try/catch.
- Keep feature logic in `src/<feature>/` free of Next.js and React imports. Oxlint enforces it.
- Import a file from another folder as `#<folder>/<file>.ts` (the `imports` field in `package.json`). Only a file in the same folder is imported as `./<file>.ts`. Oxlint rejects `../`.
- Test behaviour through integration tests (`pnpm test`) and e2e tests (`pnpm test:e2e`). Tests never call paid model APIs.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
