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

## Architecture

Three containers: the Next.js app, a worker and Postgres. The app only writes rows and reads them back. Every model call and page fetch happens in the worker, as jobs in a Postgres queue (pg-boss). Each job ends in one transaction that stores its result and queues the next step, so a failed or slow call holds up only its own job, and the queue retries it.

```mermaid
flowchart LR
  run[Run prompts] --> answer["Answer: one job per prompt and model"]
  answer --> extract["Read claims: one job per answer"]
  extract -->|last answer of the run| group["Group claims: one job per run"]
  group --> pick["Pick pages on the brand's site: one job per run"]
  pick --> read["Read a page: one job per page"]
  read --> check["Check the page against every claim: one job per page"]
```

The run page shows each step as it finishes. Mentions, outcomes, accuracy and Needs update are not stored: they are computed from the stored answers and quotes when the page is read, so a rule change applies to past runs without new model calls.

## Claims, evidence and verdicts

A claim is a fact about the brand that an answer states, such as "the Pro plan costs $245 per month". Every page read for the run is checked against all its claims: the model quotes the passages that support, contradict or relate to each claim, and the code keeps a quote only if it is on the page word for word. Each quote links to the stored page text with the quote highlighted.

A page Supports a claim when it has only supporting quotes, Contradicts when only contradicting ones, Mixed when both and Nothing relevant otherwise. A claim is Confirmed or Conflicting by the brand's own pages, or by other sites when the brand's pages settle nothing: any page that contradicts it makes it Conflicting, else any that supports it makes it Confirmed, else it is Inconclusive. Other sites that disagree with each other leave a claim Inconclusive, shown first with a note that the brand's own pages say nothing about it. A claim needs an update when the brand's own pages both support and contradict it.

**Accuracy** is the share of statements that are confirmed: confirmed statements divided by all statements, per model and overall. A statement is one claim stated in one answer; an answer that states a claim twice counts once.

### How good the check is

`pnpm eval` runs the real check on 6 saved pages (5 of Peec AI's site and one old review) against 24 claims, and compares the result with 67 verdicts labelled by hand. In the last run 63 of 67 page verdicts agreed, and the overall outcome agreed for 16 of 18 claims. The misses are all the same trap: a page of plans for agencies contradicts claims that AI models made about the plans for brands ("Claude only on Enterprise"), because the claim does not say which plan it means.

## Cost per check

Every model call records its cost, and the run page shows it per step. Measured on two 6-prompt runs in `claude` mode, for brands with about 107 claims each:

| Step                              | Model                         | Cost per run                     |
| --------------------------------- | ----------------------------- | -------------------------------- |
| Reading claims out of 12 answers  | Claude Haiku 5.5              | $0.015–0.017                     |
| Grouping claims                   | Claude Haiku 5.5              | $0.003–0.005                     |
| Picking pages on the brand's site | Claude Haiku 5.5              | $0.001                           |
| Checking pages against all claims | Claude Haiku 5.5, high effort | $0.19 for 23 pages, $0.46 for 43 |

Checking costs about $0.008–0.011 a page, or $0.002–0.005 per claim with everything before it. The answers themselves cost more: about $0.2 a run with Claude Haiku standing in, and about $1 with GPT-6.2 Sol and Gemini 4 Hydrogen with web search.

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

## Known limits

- Pages are read as the server sends them: text that only JavaScript draws, PDFs and pages behind bot protection (G2, Reddit, Trustpilot) are not read.
- A page that describes several offerings (plans for agencies next to plans for brands) can contradict a claim meant for one of them, and two such pages on the brand's site can raise a false Needs update.
- When the brand's site says nothing about a fact, other sites decide, and reviews go out of date at different speeds. If they disagree the claim stays Inconclusive, so an AI error that some old reviews repeat is shown as unsettled, not as wrong. The fix on the brand's side is the same either way: state the fact on its own site.
- A claim is one fact, so an answer that copies a pricing table becomes dozens of claims: one answer in the live run gave 76. Every page is checked against all of them, and a check took up to two minutes at 204 claims.
- Answers come from the model APIs with web search, not from the ChatGPT or Gemini apps, which add their own instructions, memory and location.
- No users or sign-in: anyone who can open the app can change every project.
- Projects cannot be deleted, and their brand name and website cannot be changed.

## Skipped

Of the bonus tasks, only the cost per check is in the UI. Not done: marking a claim Accurate or Inaccurate, detecting opposite claims ("has a free plan" and "has no free plan" stay two claims, each with its own verdict), "leans confirmed" from related pages, and scheduled daily runs with a check history. Daily runs were skipped on purpose: each run costs about $1.5, and a brand manager who does not look every day would pay for runs nobody reads.

## With another week

- **Claim history across runs, and an Accurate or Inaccurate mark.** It would show whether a fix on the site reached the AI answers. Claims are worded differently in every run, so matching them needs one more model call per run.
- **A second look at Needs update.** One small call that sees both disagreeing quotes with their page titles and addresses, and answers whether they are about the same offering. It costs a handful of calls per run.
- **Check again.** A button that checks the run's pages again without paying for the answers again, after the brand has fixed its site.
- **Read pages that need JavaScript**, only for brand pages that come back without the text the claims are about, such as prices drawn by a script.
