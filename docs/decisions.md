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
- **Revisit when:** a model reads each answer for claims (phase 4); the same call can decide whether the brand is named.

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
