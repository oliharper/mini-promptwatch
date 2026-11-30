# Mini Promptwatch

Tracks how AI models talk about a brand and fact-checks what they say against the brand's own pages.

## Results on Promptwatch

**Video walkthrough:** [watch](https://youtu.be/LR6Dp0U4efw)

Live run on 30 Nov 2026: 6 prompts (2 general, 4 about Promptwatch) asked to GPT-6.2 Sol and Gemini 4 Hydrogen; competitors Peec AI, Profound and Otterly.AI.

- **Promptwatch's own pages say different things.** In 5 of the 6 Conflicting claims the check found one Promptwatch page for the claim and another against it. The docs: "There is no cap on how many models a monitor or project can track". The AI agent instructions: "4 of your choice". Needs update shows both quotes for 5 pages without deciding which is right; they may describe different offers.
- **Missing from general questions:** 0 of 4 answers name Promptwatch; Peec AI, Profound and Otterly.AI 4 of 4 (Visibility by prompt, below).
- **Accuracy 94%:** 269 of 286 statements confirmed. Of 204 claims, 187 Confirmed, 11 Inconclusive, 6 Conflicting.
- **$1.01** for the run, 56 model calls.

![Run overview: visibility, accuracy, conflicts, Needs update, cost, and visibility by prompt](docs/screenshots/overview.png)

![Claims filtered by outcome, contradicted ones first](docs/screenshots/claims.png)

![One claim: what the AI said next to the page that decides it, then all evidence](docs/screenshots/claim.png)

![Needs update: two Promptwatch pages that say different things about the same fact](docs/screenshots/needs-update.png)

## Run it

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000, create a project with a few questions and click "Run prompts".

No `.env` needed: fake models replay saved answers about Peec AI, so name a project Peec AI to see claims and verdicts. For real answers, copy `.env.example` to `.env` and set `MODELS`:

| `MODELS` | Who answers                                                                   | Needs                                     |
| -------- | ----------------------------------------------------------------------------- | ----------------------------------------- |
| `fake`   | Saved answers, no network. The default.                                       | nothing                                   |
| `claude` | Claude Haiku with web search stands in for both tracked models.               | `ANTHROPIC_API_KEY`                       |
| `live`   | GPT-6.2 Sol and Gemini 4 Hydrogen with web search, through Vercel AI Gateway. | `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY` |

## Architecture

```mermaid
flowchart TB
  user(["Browser"])
  subgraph compose ["docker compose"]
    app["Next.js app"] -->|"rows + first jobs"| db[("Postgres<br/>data + job queue")]
    db <-->|"jobs, results,<br/>next jobs"| worker["Worker"]
  end
  subgraph outside ["Outside services"]
    gateway["Vercel AI Gateway<br/>GPT-6.2 Sol, Gemini 4 Hydrogen"]
    anthropic["Anthropic API<br/>Claude Haiku 5.5"]
    web["Brand site and<br/>cited pages"]
  end
  user -->|"start run, read results"| app
  worker -->|"answers"| gateway
  worker -->|"claims, checks"| anthropic
  worker -->|"page fetch"| web
```

The app writes rows and reads them; the worker makes every model call and page fetch, as jobs from a queue in Postgres (pg-boss). A run is six steps, each queuing the next:

1. **Answer:** a job per prompt and model.
2. **Read claims:** a job per answer that names the brand.
3. **Group equal claims:** a job per run, after the last answer.
4. **Pick pages:** up to 15 on the brand's site, a job per run.
5. **Read a page:** a job per page, picked or cited by an answer.
6. **Check the page against every claim:** a job per page.

Verdicts, accuracy and visibility are computed when a page opens, never stored.

## Claims, evidence and verdicts

- **Claim:** one fact about the brand that an answer states and the brand's site could settle ("the Pro plan costs $245 per month"). No opinions or comparisons.
- **Evidence:** each page is checked against all claims. The model quotes passages for or against; the code keeps only quotes found on the page word for word. Each quote opens highlighted on the stored page.
- **Page verdict:** Supports, Contradicts, Mixed (both) or Nothing relevant.
- **Outcome:** the brand's own pages decide, other sites only when those are silent. Contradicts makes a claim Conflicting, else Supports makes it Confirmed, else it is Inconclusive.
- **Needs update:** the brand's own pages both support and contradict a claim.

**Accuracy** is confirmed statements divided by all statements, per model and overall. A statement is one claim in one answer.

**Eval:** `pnpm eval` checks 6 saved pages against 24 claims; 63 of 67 hand-labelled verdicts agree.

## Key decisions

- **The brand's site comes first.** Otherwise single reviews made 28 of 106 claims Conflicting in a trial. Price: an AI error that reviews repeat stays Inconclusive.
- **The model quotes, the code decides.** Every verdict can be checked in a click, and a rule change reaches old runs without new calls.
- **Every step is a job in the same Postgres.** A result and the next job are one transaction; a failed call retries alone. Revisit with several workers or services.
- **Claude Haiku 5.5 at high effort, one call per page.** Sonnet missed a real conflict; Opus caught it at 12 times the price. Revisit with `pnpm eval`.
- **One fact per claim**, so each gets one verdict. Price: a copied pricing table becomes dozens of claims.
- **No headless browser.** Saves about 5 seconds a page. Price: text drawn by JavaScript is missed.

## Cost per check

From the live run above:

| Step                                       | Model                                          | Cost  |
| ------------------------------------------ | ---------------------------------------------- | ----- |
| 12 answers                                 | GPT-6.2 Sol, Gemini 4 Hydrogen with web search | $0.55 |
| Reading and grouping claims, picking pages | Claude Haiku 5.5                               | $0.02 |
| Checking 34 pages against 204 claims       | Claude Haiku 5.5, high effort                  | $0.44 |

The fact check costs about $0.013 a page, or $0.002 a claim, and grows with claims times pages.

## Known limits

- Text drawn only by JavaScript, PDFs and pages behind bot protection (G2, Reddit, Trustpilot) are not read.
- A page covering several offers (agency and brand plans) can contradict a claim about the other one and raise a false Needs update. These are the eval's remaining misses.
- When the brand's site is silent and other sites disagree, an AI error stays Inconclusive.
- Answers come from the model APIs, not the ChatGPT or Gemini apps.

## Skipped

Of the bonus tasks only the cost per check is built. Not done: marking claims Accurate or Inaccurate, detecting opposite claims, "leans confirmed", and daily runs with a history per claim. Daily runs on purpose: about $1 a run, paid whether anyone reads it or not.

## With another week

- **A second look at Needs update:** one small call that sees both quotes and says whether they are about the same offer, to drop false flags.
- **Check again:** check a run's pages again without paying for new answers, so a brand sees whether its fix landed.

## Develop and test

Requires Node 26 and pnpm.

```bash
pnpm install
cp .env.example .env
docker compose up -d db
pnpm db:migrate
pnpm dev          # app on http://localhost:3000
pnpm dev:worker   # worker
```

```bash
pnpm format:check && pnpm lint && pnpm typecheck
pnpm test         # integration tests on a throwaway Postgres, fake models
pnpm test:e2e     # its own docker compose stack on port 3100, fake models
pnpm eval         # the labelled check eval, real model, about $0.04
```
