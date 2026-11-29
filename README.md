# Mini Promptwatch

Tracks how AI models talk about a brand and fact-checks their claims against the pages they come from.

## Run it

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000, create a project with a few questions and click "Run prompts".

Out of the box the answers come from fake models: no keys, no cost. To get real answers, put these in `.env` (see `.env.example`) before `docker compose up`:

| `MODELS` | Who answers                                                                   | Needs                                     |
| -------- | ----------------------------------------------------------------------------- | ----------------------------------------- |
| `fake`   | A fixed answer, no network. The default.                                      | nothing                                   |
| `claude` | Claude Haiku with web search stands in for both tracked models.               | `ANTHROPIC_API_KEY`                       |
| `live`   | GPT-6.2 Sol and Gemini 4 Hydrogen with web search, through Vercel AI Gateway. | `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY` |

In `claude` and `live` modes, Claude Haiku reads the claims about the brand out of every answer and picks the brand's pages to check them against, and the worker reads those pages and the pages the answers cite. In `fake` mode the saved answers describe tools such as Peec AI, so a project with the brand Peec AI shows their claims, and the pages come from a saved copy of peec.ai and the pages the answers cite.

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

See [docs/decisions.md](docs/decisions.md).

## Not done yet

- Pages are read as the server sends them: text that only JavaScript draws, PDFs and pages behind bot protection (G2, Reddit, Trustpilot) are not read.
- No users or sign-in: anyone who can open the app can change every project.
- Projects cannot be deleted, and their brand name and website cannot be changed.
