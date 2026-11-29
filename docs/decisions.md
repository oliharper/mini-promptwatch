# Decisions

Each entry: what we chose, what we turned down, what it costs, and when to revisit it, where those apply.

## Job queue in the same Postgres

- **Chose:** pg-boss in the app's Postgres. A row and its job are written in one transaction, so no outbox is needed.
- **Turned down:** a separate broker (Redis, SQS).
- **Costs:** the queue shares the database's resources.
- **Revisit when:** a second service needs the same events, or the job load slows the database.

## One job per prompt and model

- **Chose:** a run makes one job for each prompt and tracked model, so a model that fails or hangs never holds up the others. Up to four calls run at a time; a call still running after two minutes is stopped.
- **Costs:** more jobs to follow; the run's status is derived from its answers instead of stored.

## Retries only in the queue

- **Chose:** the queue retries a failed attempt twice, after about 30 s and then 60 s. The AI SDK's own retries are off, since two retry layers would multiply the paid calls. An error a retry cannot fix (a bad key, a spent budget, a model the plan does not include) fails the answer at once.
- **Turned down:** retries in the AI SDK as well.
- **Costs:** a passing failure takes a minute or more to recover instead of seconds.

## Dead letter queue for answers

- **Chose:** a job the queue gives up on, because its retries ran out or the worker died during the last one, moves to `answer-failed`, whose handler marks the answer failed. The worker restarts by itself after a crash.
- **Costs:** a second queue; an answer whose worker died fails only after the two-minute limit and the queue's next check.

## Answers keep the prompt they sent

- **Chose:** an answer stores a copy of the prompt text, and its link to the prompt is cleared when the prompt is deleted. Editing or deleting a prompt changes only future runs.
- **Costs:** the prompt text is stored once per answer.

## Cited pages are what the model cites

- **Chose:** the citations inside the text for GPT and Claude, the grounding sources for Gemini. Gemini links through Google redirects that expire, so the worker follows each one once, right after the answer, and stores the real address. If that fails the redirect link is kept: the answer is already paid for, and a retry would pay again.
- **Turned down:** every page the model searched (GPT returns dozens of pages, most of them unused).
- **Costs:** a Gemini answer waits for its redirects to resolve.

## Limited web search

- **Chose:** at most 2 searches per answer (`MAX_SEARCHES` in `src/runs/models.ts`) and the smallest search context. GPT takes a hard limit. Gemini's Google Search grounding has none; less thinking is the closest control. One prompt costs about $0.17 for both models (GPT $0.05, Gemini $0.11), down from $0.28.
- **Turned down:** no limit.
- **Costs:** GPT searched 2 times instead of 5 and cited 6 pages instead of 7. Gemini barely changed: 7 searches instead of 8.
- **Revisit when:** answers miss pages a buyer would see; raise the limit to 3.

## Who answers: fake, claude or live

- **Chose:** `MODELS` picks the answerer. `fake` costs nothing and is the default for tests and a first `docker compose up`; `claude` (Claude Haiku with web search) stands in for both models during development; `live` calls the tracked models through Vercel AI Gateway.
- **Costs:** `claude` answers differ from the real models, so live runs are still needed before a demo.

## Run in progress, page that refreshes

- **Chose:** while a run is in progress, "Run prompts" opens it instead of starting another, so a double click never pays twice. The run page refreshes every 3 seconds until every answer is in.
- **Turned down:** a push channel (SSE, websockets).
- **Costs:** a few extra page renders per run; answers take 10 to 60 seconds, so the delay is not visible.

## Times in UTC

- **Chose:** times are shown in UTC, because the server renders them and does not know the viewer's time zone.
- **Revisit when:** people in other time zones use the app.

## Mentions are found by name

- **Chose:** a brand counts as named when its name appears in the answer as a whole word, in any case, with any single character or none between the parts of the name, so "Otterly.AI", "OtterlyAI" and "otterly ai" all match. Links are removed first, so a name inside an address does not count.
- **Turned down:** a plain substring (matches "Promptwatcher" and addresses); aliases typed by the user; a model call per answer.
- **Costs:** a name that is also a common word gives false matches ("a profound shift" names Profound); "Prompt Watch" written apart is missed; a name that appears only as link text is missed.
- **Revisit when:** misses start to matter; a list of aliases on the project is cheaper than asking a model. Phase 4 kept the name match even though a model now reads each answer for claims: the match is free, gives the same result every time and applies to old runs.

## Visibility is computed, not stored

- **Chose:** mentions and visibility are computed from the answer text each time the run page renders. Edited competitors and better matching apply to old runs too, so runs stay comparable.
- **Costs:** the run page matches every name against every answer on each render, a few dozen regex tests.
- **Revisit when:** finding a mention costs a model call; then store the result.

## Visibility counts answers received

- **Chose:** for each model, the answers that name a brand out of the answers received, shown as "2 of 5 · 40%". Failed and waiting answers are left out and counted separately, since a failure says nothing about the brand.
- **Turned down:** counting a failed answer as "not named", which lowers visibility for an outage.
- **Costs:** two models can have different bases when one of them failed; the counts show it.

## Competitors are a list on the project

- **Chose:** a text array on the project, typed as one comma-separated field (spaces and repeats dropped, at most 10). They can be changed on the project page; the brand name and website still cannot.
- **Turned down:** a table of competitors; editing the whole project, since renaming the brand would change what past runs mean.
- **Costs:** a competitor has a name and nothing else.
- **Revisit when:** a competitor needs its own data, such as a website or aliases.

## Fake answers are saved real ones

- **Chose:** fake mode answers with a real GPT and Gemini answer saved from a live run (`src/runs/fake-answers.json`, text and cited pages), so tests and a free demo work on real text.
- **Costs:** every prompt gets the same answer in fake mode.

## A claim is a fact the brand's own site can decide

- **Chose:** a claim is a fact about the brand that its own website could confirm or refute: prices and plans, limits, features, integrations, supported platforms, trials, compliance, facts about the company. Each claim holds one value ("the Starter plan costs $95 per month" and "the Starter plan includes 50 prompts" are two claims) and names the brand and any condition, so it reads on its own.
- **Turned down:** opinions ("best for small teams"), rankings and comparisons, claims about competitors, advice. The brand's pages cannot decide them, so they would only ever be inconclusive.
- **Costs:** a comparison a buyer reads ("cheaper than Otterly") is not checked; only the fact about the brand inside it is kept.

## Claims are read from each answer as it arrives

- **Chose:** saving an answer queues the extraction of its claims in the same transaction. An answer that does not name the brand (the same name match as visibility) is marked done without a model call. Extraction retries and fails like answers do: twice, then its dead letter queue marks it failed, and the answer shows the error.
- **Turned down:** a button after the run (an extra click and a run that is finished but not checked); extraction inside the answer job (a failed extraction would look like a failed answer); one call for all answers of a run (a long input misses more claims, and a retry pays for every answer).
- **Costs:** every run pays for its claims; two more queues, each with a dead letter queue.

## Grouping starts once, after the last extraction

- **Chose:** the transaction that finishes an answer's claims, or fails the answer (which fails its claims too), locks the run row and counts the answers still waiting for claims. Only the one that counts none queues the grouping. The lock makes the last two wait for each other, so the second one sees the first. The model call happens before this short transaction, so waiting never repeats a paid call. A failed answer or a failed extraction does not hold up the others.
- **Costs:** the run row is locked for a moment each time an answer finishes.

## Claims are checked in code

- **Chose:** a claim is kept only if its quote appears in the answer (after spaces, quotes, dashes and markdown asterisks are evened out) and the claim names the brand. Dropped claims are written to the worker log. A claim the grouping leaves out becomes its own group; a claim it places twice stays in the first group.
- **Turned down:** keeping such claims marked as unverified. A claim without its source in the answer may have been made up by the extraction.
- **Costs:** a true claim with a sloppy quote is lost.
- **Revisit when:** more than 1 claim in 20 is dropped; even out more characters.

## Equal claims are the same fact with the same value

- **Chose:** one model call groups all claims of a run. Claims with the same fact and value are one group however they are worded; different values stay apart ("$95" and "$89"), so a later check can show the conflict. The model returns only the claim numbers of each group, and a group takes the wording of its first claim, so the model writes no new text. Groups belong to one run; a new run groups its own claims.
- **Turned down:** embeddings with a similarity threshold ("Starter costs $95" and "Pro costs $245" sit close together and would merge); grouping each answer's claims into the existing groups as they arrive (needs the grouping of a run to run one at a time).
- **Costs:** grouping waits for the last answer.
- **Revisit when:** a run has around 100 answers; split the grouping.

## Claims are stored, counts are computed

- **Chose:** each claim an answer states is stored with its quote, linked to its group; each answer and each run store the status of their claims. The counts per model are computed when the run page renders. A count is the number of answers that state the claim, out of the answers checked for claims, so an answer that says the same thing twice counts once.
- **Costs:** unlike mentions, claims of old runs do not change when the instructions improve.

## Fake claims are saved real ones

- **Chose:** in fake mode the extraction returns the claims Claude Opus found in the saved fake answers for the brand Peec AI (`src/claims/fake-claims.json`), and the grouping puts claims with the same wording together. The code checks still run on them.
- **Costs:** fake mode shows claims only for a project whose brand is Peec AI, and it never groups claims of different models.

## Claims are read by Claude Opus 5.5

- **Chose:** Claude Opus 5.5 at medium effort for both the extraction and the grouping (`claimsModel` in `src/claims/models.ts`).
- **Turned down:** Claude Sonnet 5.5 at medium effort, the plan before a comparison on the same four answers (the two saved fake answers and two Claude Haiku answers to "How much does Peec AI cost and what does each plan include?"):

  |                     | Sonnet 5.5 | Opus 5.5 |
  | ------------------- | ---------- | -------- |
  | Cost per answer     | $0.015     | $0.033   |
  | Claims found        | 82         | 109      |
  | Dropped by the code | 0          | 0        |
  | Seconds per answer  | 4–8        | 5–13     |
  | Grouping            | $0.007     | $0.031   |

  Sonnet kept lists in one claim ("tracks visibility, brand position, and sentiment daily", "includes API access and SSO") and then grouped the last one with the separate API and SSO claims, which are two facts. Opus split them, and its claims more often read on their own ("costs $95 per month for its entry plan" where Sonnet wrote "on the plan described"). Neither model used any thinking tokens for the extraction.

- **Costs:** about twice as much: roughly $0.40 instead of $0.20 for the claims of a 6-prompt run, next to about $1 for the answers.
- **Revisit when:** the eval set measures both on labelled answers.
