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

## Claims, evidence and verdicts

A claim is a fact about the brand that an answer states, such as "the Pro plan costs $245 per month". Every page read for the run is checked against all its claims: the model quotes the passages that support, contradict or relate to each claim, and the code keeps a quote only if it is on the page word for word. Each quote links to the stored page text with the quote highlighted.

A page Supports a claim when it has only supporting quotes, Contradicts when only contradicting ones, Mixed when both and Nothing relevant otherwise. A claim is Confirmed or Conflicting by the brand's own pages, or by other sites when the brand's pages settle nothing: any page that contradicts it makes it Conflicting, else any that supports it makes it Confirmed, else it is Inconclusive. Other sites that disagree with each other leave a claim Inconclusive, shown first with a note that the brand's own pages say nothing about it. A claim needs an update when the brand's own pages both support and contradict it.

**Accuracy** is the share of statements that are confirmed: confirmed statements divided by all statements, per model and overall. A statement is one claim stated in one answer; an answer that states a claim twice counts once.

Checking the pages of a 6-prompt live run costs about $0.5 with Claude Haiku, next to about $1 for the answers.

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
pnpm test:e2e     # starts its own docker compose stack on port 3100, with fake models and no keys
```

`pnpm eval` checks saved pages against hand-labelled verdicts with the real judge model. It needs `ANTHROPIC_API_KEY` and costs about $0.04 a run.

## Decisions

See [docs/decisions.md](docs/decisions.md).

## Not done yet

- Pages are read as the server sends them: text that only JavaScript draws, PDFs and pages behind bot protection (G2, Reddit, Trustpilot) are not read.
- A page that describes several offerings (plans for agencies next to plans for brands) can contradict a claim meant for one of them.
- No users or sign-in: anyone who can open the app can change every project.
- Projects cannot be deleted, and their brand name and website cannot be changed.
