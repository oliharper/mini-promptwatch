# Mini Promptwatch

Tracks how AI models talk about a brand and fact-checks their claims against the pages they come from.

## Run it

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000, create a project with a few questions and click "Run prompts".

Out of the box the answers come from fake models: no keys, no cost. To get real answers, put these in `.env` (see `.env.example`) before `docker compose up`:

| `MODELS` | Who answers                                                                   | Needs                |
| -------- | ----------------------------------------------------------------------------- | -------------------- |
| `fake`   | A fixed answer, no network. The default.                                      | nothing              |
| `claude` | Claude Haiku with web search stands in for both tracked models.               | `ANTHROPIC_API_KEY`  |
| `live`   | GPT-6.2 Sol and Gemini 4 Hydrogen with web search, through Vercel AI Gateway. | `AI_GATEWAY_API_KEY` |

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
pnpm test         # integration tests on a throwaway Postgres in Docker, fake models
pnpm test:e2e     # starts the docker compose stack with fake models, or reuses a running one
```

## Decisions

- The job queue (pg-boss) lives in the same Postgres as the data, so a row and its job are written in one transaction and no outbox is needed. The cost: the queue shares the database's resources. A separate broker pays off once a second service needs the same events or the job load starts to slow the database.

- A run asks every prompt to every tracked model. Each pair is its own job, so one model failing or slow never holds up the others. The queue retries a failed attempt twice; the AI SDK's own retries are off, since two retry layers would multiply the paid calls. Errors a retry cannot fix (a bad key, a spent budget) fail the answer at once. When the queue gives up on a job, because its retries ran out or the worker died during the last one, it moves the job to a dead letter queue whose handler marks the answer failed, so no run waits forever.
- An answer keeps a copy of the prompt it sent, so editing or deleting a prompt never changes stored results.
- Cited pages are the ones the model points to: the citations in the text for GPT and Claude, the grounding sources for Gemini. Gemini links to pages through temporary Google redirects, which the worker follows once to store the real address.
- While a run is in progress, "Run prompts" opens it instead of starting another: a double click would pay twice. The run page refreshes itself every 3 seconds until every answer is in; answers take 10 to 60 seconds, so a push channel would add moving parts for no visible gain.

## Not done yet

- No users or sign-in: anyone who can open the app can change every project.
- Projects cannot be edited or deleted.
- No competitors field yet. It comes with a use: counting how often the models name each competitor in the same answers.
