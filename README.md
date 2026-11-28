# Mini Promptwatch

Tracks how AI models talk about a brand and fact-checks their claims against the pages they come from.

## Run it

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000.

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

## Decisions

- The job queue (pg-boss) lives in the same Postgres as the data, so a row and its job are written in one transaction and no outbox is needed. The cost: the queue shares the database's resources. A separate broker pays off once a second service needs the same events or the job load starts to slow the database.

## Not done yet

- No users or sign-in: anyone who can open the app can change every project.
- Projects cannot be edited or deleted.
- No competitors field yet. It comes with a use: counting how often the models name each competitor in the same answers.
