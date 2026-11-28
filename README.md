# Mini Promptwatch

Tracks how AI models talk about a brand and fact-checks their claims against the pages they come from.

> Work in progress. This README grows with each phase; architecture, costs and limits come at the end.

## Run it

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000. Compose starts Postgres and three services built from one image:

| Service   | What it does                                                                |
| --------- | --------------------------------------------------------------------------- |
| `db`      | Postgres. Holds the app's tables and the pg-boss job queue.                 |
| `migrate` | Applies our SQL migrations and pg-boss's schema, then exits.                |
| `app`     | The Next.js web app. Writes data and enqueues jobs in one transaction.      |
| `worker`  | Takes jobs from the queue and processes them. Scales separately from `app`. |

## Develop

Requires Node 26 and pnpm (version pinned in `package.json`).

```bash
pnpm install
cp .env.example .env
docker compose up -d db
pnpm db:migrate
pnpm dev          # web app on http://localhost:3000
pnpm dev:worker   # worker, restarts on file changes
```

After changing a `schema.ts`, run `pnpm db:generate` to create the SQL migration in `drizzle/`.

## Check

```bash
pnpm format:check && pnpm lint && pnpm typecheck
pnpm test:e2e     # starts the docker compose stack, or reuses a running one
```

## Layout

- `src/app/` is the Next.js layer: pages and server actions only. Nothing else may import Next.js or React (enforced by Oxlint).
- `src/<feature>/` holds one feature's logic and its tables (`schema.ts`). `src/projects/` holds projects and their prompts. `src/ping/` and `e2e/queue.spec.ts` are temporary scaffolding that proves the queue path; real runs replace them.
- Styles are Tailwind CSS classes in the components; shared building blocks (button, input, link) are small components in `src/app/components.tsx`. `lint/tailwind.js` enforces this with Oxlint: classes live in the file that renders them (never imported from another module), and spacing uses whole steps of the Tailwind scale.
- `src/db/` is the database client and the migrate script; `src/queue.ts` sets up pg-boss; `src/worker.ts` is the worker entry point.
- `e2e/` holds Playwright tests that run against the compose stack.
