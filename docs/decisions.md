# Decisions

The full record for working on the code. `README.md` lists only the key decisions. Each entry: what we chose, what we turned down, what it costs, and when to revisit it, where those apply.

## Job queue in the same Postgres

- **Chose:** pg-boss in the app's Postgres. A row and its job are written in one transaction, so no outbox is needed.
- **Turned down:** a separate broker (Redis, SQS).
- **Costs:** the queue shares the database's resources.
- **Revisit when:** a second service needs the same events, or the job load slows the database.

## Workers check the queue every half second

- **Chose:** every worker asks the queue for a job every 0.5 seconds, the shortest pg-boss allows, instead of its default 2. A run is a chain of jobs (answer, claims, grouping, picking, reading), and each step waited up to 2 seconds for the next check: in fake mode a run took 4 to 8 seconds to group its claims, now about 1.
- **Turned down:** LISTEN/NOTIFY, where Postgres wakes the workers the moment a job is written. The first job started within 0.05 seconds, but a notice comes once per insert, not once per job: when picking queued 46 reads at once, each reader took one job and then waited for its fallback check, 30 seconds by default, and only 32 of 46 were read after two minutes. With a 2-second fallback it drains no faster than plain 2-second polling. It also holds a connection open for listening and does not work through a connection pooler like PgBouncer. Fetching batches of 8 per poll: a quarter of the idle queries, but a batch waits for its slowest page, so 46 pages of 0.2 to 2 seconds took 11 seconds instead of 7.
- **Costs:** an idle worker sends about 46 small queries a second, one per waiting job slot (23 slots), about 4% of one CPU core in Postgres.
- **Revisit when:** several worker containers run at once or the idle load shows on the database; then a broker that pushes jobs to the workers (SQS, Redis) instead of polling.

## One job per prompt and model

- **Chose:** a run makes one job for each prompt and tracked model, so a model that fails or hangs never holds up the others. Up to four calls run at a time; a call still running after two minutes is stopped.
- **Costs:** more jobs to follow; the run's status is derived from its answers instead of stored.

## Retries only in the queue

- **Chose:** the queue retries a failed attempt twice, after about 30 s and then 60 s. The AI SDK's own retries are off, since two retry layers would multiply the paid calls. An error a retry cannot fix (a bad key, a spent budget, a model the plan does not include) fails the answer at once.
- **Turned down:** retries in the AI SDK as well.
- **Costs:** a passing failure takes a minute or more to recover instead of seconds.

## Dead letter queue for answers

- **Chose:** a job the queue gives up on, because its retries ran out or the worker died during the last one, moves to `answer-failed`, whose handler marks the answer failed. The worker restarts by itself after a crash.
- **Costs:** a second queue; an answer whose worker died fails only after the ten-minute limit and the queue's next check.

## Answers keep the prompt they sent

- **Chose:** an answer stores a copy of the prompt text, and its link to the prompt is cleared when the prompt is deleted. Editing or deleting a prompt changes only future runs.
- **Costs:** the prompt text is stored once per answer.

## Cited pages are what the model cites

- **Chose:** the citations inside the text for GPT and Claude, the grounding sources for Gemini. Gemini links through Google redirects that expire, so the worker follows each one once, right after the answer, and stores the real address. If that fails the redirect link is kept: the answer is already paid for, and a retry would pay again. Reading the cited pages later follows the link again, with retries, and stores the address it lands on.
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

- **Chose:** while a run is in progress, "Run prompts" opens it instead of starting another, so a double click never pays twice. The run page refreshes every second until the run is done.
- **Turned down:** a push channel (SSE, websockets).
- **Costs:** each refresh runs the page's queries again on the server, and React changes only the parts of the page that changed; a run of 10 to 60 seconds costs 10 to 60 of them per open page.

## Times in UTC

- **Chose:** times are shown in UTC, because the server renders them and does not know the viewer's time zone.
- **Revisit when:** people in other time zones use the app.

## Mentions are found by name

- **Chose:** a brand counts as named when one of its names appears in the answer as a whole word, in any case, with any single character or none between the parts of the name, so "Otterly.AI", "OtterlyAI" and "otterly ai" all match. Links are removed first, so a name inside an address does not count. The brand's names are its name and the other names typed on the project, such as "Peec" for "Peec AI" or "Prompt Watch" for "Promptwatch": answers often shorten a name, and the saved GPT answer writes "Peec" alone 2 times out of 4. The same names decide whether an answer goes to claim extraction and whether a claim names the brand, so a short name loses neither visibility nor claims. A competitor has one name; typing its shortest form ("Otterly") also matches the longer ones ("Otterly.AI").
- **Turned down:** a plain substring (matches "Promptwatcher" and addresses); a model call per answer; other names for competitors (the shortest form already covers most cases).
- **Costs:** a name that is also a common word gives false matches ("a profound shift" names Profound), and an other name that is a common word adds more; a name that appears only as link text is missed. The claim instructions use only the brand's main name.
- **Revisit when:** misses remain after other names are typed. Phase 4 kept the name match even though a model now reads each answer for claims: the match is free, gives the same result every time and applies to old runs.

## Visibility is computed, not stored

- **Chose:** mentions and visibility are computed from the answer text each time the run page renders. Edited competitors and better matching apply to old runs too, so runs stay comparable.
- **Costs:** the run page matches every name against every answer on each render, a few dozen regex tests.
- **Revisit when:** finding a mention costs a model call; then store the result.

## Visibility counts answers received

- **Chose:** for each model, the answers that name a brand out of the answers received, shown as "2 of 5 · 40%". Failed and waiting answers are left out and counted separately, since a failure says nothing about the brand.
- **Turned down:** counting a failed answer as "not named", which lowers visibility for an outage.
- **Costs:** two models can have different bases when one of them failed; the counts show it.

## Other names and competitors are lists on the project

- **Chose:** two text arrays on the project, each typed as one comma-separated field (spaces and repeats dropped, at most 10). Both can be changed on the project page and change the visibility of old runs too, since mentions are computed when a page renders; claims already read from old answers stay as they are. The brand name and website still cannot be changed.
- **Turned down:** a table of competitors; editing the whole project, since renaming the brand would change what past runs mean. An other name only adds matches, so it does not.
- **Costs:** a competitor has a name and nothing else.
- **Revisit when:** a competitor needs its own data, such as a website or other names.

## Fake answers are saved real ones

- **Chose:** fake mode answers with a real GPT and Gemini answer saved from a live run (`src/runs/fake-answers.json`, text and cited pages), so tests and a free demo work on real text.
- **Costs:** every prompt gets the same answer in fake mode.

## A claim is a fact the brand's own site can decide

- **Chose:** a claim is a fact about the brand that its own website could confirm or refute: what it offers, what it costs, what it includes, where and how it is available, facts about the company. The instructions name no kind of business, so the same text works for software, hardware or services; their examples use a brand with a few products. Each claim holds one fact, because it gets one verdict and a claim with two facts can be half right ("the standing desk costs €489 and comes in four colours" is two claims, and a list of three items is three) and keeps a condition only when the fact is wrong without it, such as the plan or the billing period, so qualifiers do not multiply claims. A fact counts wherever the answer states it, also inside reasoning or a table; a fact the answer only implies is left out. The quote is the shortest passage that states the fact.
- **Turned down:** opinions ("best for small teams"), rankings and comparisons, claims about competitors, advice. The brand's pages cannot decide them, so they would only ever be inconclusive. Quoting the whole sentence or list item: easier to read, but the same long passage is copied for every claim in it, which doubled the cost of an extraction. Giving only the reason for one fact per claim, without the rule and its examples: Claude Sonnet then kept about one claim in six as a list. With the reason next to the rule and examples it was about one in twenty. A rule that keeps a statement about a whole set as one claim ("the self-serve plans don't include API access" instead of one claim per plan): tried twice, it brought lists back ("tracks visibility, position and sentiment") and once made up a claim about all plans that the answer did not state.
- **Costs:** a comparison a buyer reads ("cheaper than Otterly") is not checked; only the fact about the brand inside it is kept. Quotes are sometimes cut mid-phrase ("**$245/month** (Pro"). A statement about several plans at once sometimes becomes one claim per plan, up to six rows for "the self-serve tiers don't include API or MCP access".

## A fact the answer hedges is a claim like any other

- **Chose:** a fact the answer presents as uncertain or out of date ("one review says there is a free trial") is extracted, stated plainly and counted in accuracy like an asserted one. A buyer reads it as a fact all the same.
- **Turned down:** marking such claims `unsure` and leaving them out of accuracy, which the app did until the demo preparation. On 979 claims read from real GPT, Gemini and Claude answers the mark was set on none but one Claude answer, whose web search had failed and which hedged every line. It cost a paragraph of the instructions, a column and a count on the page, and leaving such claims out of accuracy would hide the errors they carry.
- **Costs:** an answer that warns it may be wrong is scored like one that does not.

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

## Equal claims are what a reader takes as the same statement

- **Chose:** one model call groups all claims of a run. Claims that say the same thing about the same subject are one group, even if one adds a detail that does not change it ("costs $95" and "costs $95 with monthly billing"); different values stay apart ("$95" and "$89"), so a later check can show the conflict, and so does the same value for a different plan or product. The model returns only the claim numbers of each group, and a group takes the wording of its first claim, so the model writes no new text. Groups belong to one run; a new run groups its own claims.
- **Turned down:** grouping only claims that are true in exactly the same cases (it split one statement into rows over details a brand manager does not care about); embeddings with a similarity threshold ("Starter costs $95" and "Pro costs $245" sit close together and would merge); grouping each answer's claims into the existing groups as they arrive (needs the grouping of a run to run one at a time).
- **Costs:** grouping waits for the last answer. A question that asks for detail still gives many rows: two answers on a SaaS brand's plans gave about 50; putting what needs attention first is the page's job once claims are checked.
- **Revisit when:** a run has around 100 answers; split the grouping.

## Claims are stored, counts are computed

- **Chose:** each claim an answer states is stored with its quote, linked to its group; each answer and each run store the status of their claims. The counts per model are computed when the run page renders. A count is the number of answers that state the claim, out of the answers checked for claims, so an answer that says the same thing twice counts once.
- **Costs:** unlike mentions, claims of old runs do not change when the instructions improve.

## Fake claims are saved real ones

- **Chose:** in fake mode the extraction returns the claims Claude Haiku found in the saved fake answers for the brand Peec AI (`src/claims/fake-claims.json`), and the grouping puts claims with the same wording together. The code checks still run on them.
- **Costs:** fake mode shows claims only for a project whose brand is Peec AI, and it never groups claims of different models.

## Claims are read by Claude Haiku 5.5

- **Chose:** Claude Haiku 5.5 at medium effort for both the extraction and the grouping (`internalModel` in `src/models.ts`), with "Think the problem through before you answer." at the end of both instructions. Haiku thinks before it answers at medium and low effort; in a small check it left fewer lists unsplit with the line than without it. The two prompts are 1,800 to 3,300 tokens, well under the 100,000 above which Haiku costs five times more.
- **Turned down:**
  - Claude Sonnet 5.5 at medium effort, the first choice. It does not think on extraction, even with the line, explicit adaptive thinking or high effort, and costs about ten times more. Checked one request at a time on the saved Gemini answer and on a Claude Haiku answer to "How much does Peec AI cost and what does each plan include?":

    |                          | Haiku 5.5                | Sonnet 5.5         |
    | ------------------------ | ------------------------ | ------------------ |
    | Claims holding two facts | 0, 1, 0 of ~16; 1 of ~45 | 1 of ~18; 2 of ~42 |
    | Cost per answer          | ~$0.002–0.003            | ~$0.016–0.019      |
    | Grouping of 79 claims    | $0.001                   | $0.015             |
    | Seconds per answer       | 10–24                    | 4–19               |

    On the same 79 claims both made the same 56 groups.

  - Haiku at low effort: it still thinks and gave the same quality on two answers, for about 10% less; medium has more checked runs.
  - A third step that merges claims about several plans into one: it would cost little, but the per-plan claims are what show a conflict ("Pro has no API access" in one answer, "Pro includes API access" in another), and it adds a queue and a job.
  - Prompt caching: the instructions are long enough to cache (over 512 tokens), but input is a small part of the cost, so it would save about $0.001 a run.
- **Costs:** about 1 claim in 30 still holds two facts, more on answers full of lists. About $0.03 for the claims of a 6-prompt run, next to about $1 for the answers.
- **Revisit when:** claims that hold two facts give wrong verdicts once claims are checked against the site; switching to Sonnet is one line. Checking claims against the site reads the same page for many claims: cache the page or check its claims in one request, and keep each prompt under 100,000 tokens.

## Pages are read again in every run

- **Chose:** once a run's claims are grouped, the run picks and reads its pages, and keeps them with the run. A verdict is then checked against what the site says at the time of the run. A run without claims reads nothing. The code calls them sources, because Next.js reserves `src/pages` for its Pages Router.
- **Turned down:** pages kept per project and refreshed after some time: it needs rules for when a page is stale, and runs would share pages that changed in between.
- **Costs:** every run reads its pages again, about 50 for a 2-prompt run and up to about 200 for 6 prompts, which takes under a minute and costs nothing; their text takes about 15 KB a page.
- **Revisit when:** runs happen daily or projects multiply; keep a page per address and day.

## Which pages are read

- **Chose:** the brand's pages picked for the run's claims, and every page cited by an answer that states claims. Candidates are the addresses on the brand's site, including its subdomains such as help. or docs., linked from the homepage or listed in its sitemaps (up to 10 sitemap files; one that does not answer is skipped), the 200 shortest. Addresses lose their `#` part and `utm_` parameters (GPT adds `?utm_source=openai`), so a page is read once per run however it is cited.
- **Turned down:** a list of pages typed by the user; a second round of picking after reading.
- **Costs:** a page whose address says nothing about its content is rarely picked; a page linked from nowhere and missing from the sitemaps is never a candidate.

## Pages are picked by Claude Haiku 5.5

- **Chose:** one call per run with the same model and effort as the claims (`internalModel`). It gets the claims and the numbered candidates and returns up to 15 numbers; the code drops repeats and numbers outside the list, so the model cannot make up an address. Checked once on 65 claims about Peec AI and its 200 addresses: it picked the pricing, enterprise, agency pricing, product, connector and MCP pages, and every fact checked by hand (prices, annual discount, credits, SSO, API, models, countries) was on at least one of them. About $0.001 and 5 seconds a run.
- **Turned down:** Claude Sonnet 5.5, about ten times the cost for a choice Haiku already made well.
- **Costs:** two of the 15 picks were weak (a demo page and the changelog).

## A page is read as plain text, one line per block

- **Chose:** our own request and Defuddle, which keeps a page's main content and its title, date and description. Two of its cleanups are off: hidden elements stay (screen-reader labels such as "Included" in a plan table, collapsed answers), and so do blocks it scores as unimportant, because that scoring removed the "Most Popular" plan card and its price from a pricing page. `<template>` elements are removed first, because a price animation repeated its digits ("$245245"). The meta description comes first, since one pricing page drew its prices with JavaScript and named them only there. Each block is one line and each table row one line with its cells joined by " | ", so a plan stays next to its price. Only text is stored, with the page's own date as it writes it.
- **Turned down:** a headless browser, which renders JavaScript but adds about 5 seconds a page and a browser to the worker image; HTML stored next to the text.
- **Costs:** content that only JavaScript draws is missed, unless the description names it; more menu and footer lines stay in the text; pricing pages often give no date. PDFs are not read.
- **Revisit when:** a key page of the demo brand is drawn by JavaScript.

## Requests look like a browser

- **Chose:** a Chrome User-Agent and the usual browser headers. A page that still refuses is kept as not read, with the reason.
- **Turned down:** passing bot protection by imitating a browser's connection or running a real browser. G2 (Cloudflare), Reddit and Trustpilot (AWS WAF) answered 403 to both our plain and our browser-like requests; all five brand sites tried answered both.
- **Costs:** review and forum pages behind such protection are never read.
- **Revisit when:** most pages a demo brand's answers cite are behind such protection.

## One job per page

- **Chose:** picking is one job per run; it saves the pages to read and queues one job per page in the same transaction, eight read at a time. An error that may pass (a timeout, a lost connection, HTTP 5xx or 429) is retried by the queue twice, like answers; one that will not (another 4xx, not a web page) marks the page not read at once. A page still failing after its retries is marked by the dead letter queue.
- **Turned down:** one job reading all of a run's pages: a retry would read every page again, and a slow site would hold up the run.
- **Costs:** two more queues with dead letter queues, and a job per page. Each read worker waits half a second between jobs, so 46 saved pages take about 3 seconds, and longer when runs overlap.

## Fake pages are saved real ones

- **Chose:** in fake mode the pages come from `src/sources/fake-sources.json`: the 15 pages of Peec AI's site that Claude Haiku picked from its 200 addresses, offered as the only candidates and all kept, and the text of those pages and of every page the fake answers cite, read by the same code.
- **Costs:** about 700 KB in the repository; fake mode reads the same pages for every project.

## Imports from another folder start with `#`

- **Chose:** `"imports": { "#*": "./src/*" }` in `package.json`, so `#claims/claims.ts` is `src/claims/claims.ts` from any file. A file in the same folder is still imported as `./file.ts`; anything else goes through `#`, and Oxlint rejects `../`. The mapping is Node's own, so Node (worker, migrations), TypeScript, Next.js, Vitest and Oxlint all read it from the one place, with no plugin or second copy.
- **Turned down:** a `@/` alias in `tsconfig.json`: Node does not read `tsconfig.json`, so the worker would need a loader and Vitest its own copy of the alias. Paths from `src` without a prefix (`claims/claims.ts`): they look like npm packages and can clash with one. Plain relative paths: a page five folders deep imports `../../../../../claims/claims.ts`, and moving a file breaks its imports.
- **Costs:** `#` is less familiar than `@/`; a `#` path names the folder, so moving a feature folder still means updating its importers.
- **Revisit when:** the repository splits into packages; then each package gets its own `imports`, or a workspace package name replaces `#`.

## Tests

- **Chose:** integration tests (Vitest, one Postgres container for the whole run, models stubbed) for the rules in `src/`, and one e2e test per feature (Playwright against `docker compose` in fake mode) that walks it through the pages. A rule already covered by an integration test is not checked again end to end. E2E tests are independent, so they run in parallel, four at a time. They start their own compose project (`mini-promptwatch-e2e`, port 3100, its own database volume) with fake models and empty keys, so they never write into the stack in use and cannot reach a paid model. CI caches the Docker image layers in GitHub's cache, so an unchanged lockfile does not install dependencies again.
- **Turned down:** fake timers in e2e: the waits are in the worker and the browser, separate processes a test cannot fast-forward.
- **Costs:** the e2e test of reading pages waits up to 15 seconds, since every run reads 46 saved pages and parallel tests share eight readers.
- **Revisit when:** a test waits on something other than the queue.

## Types are derived and checked, never asserted

- **Chose:** a type comes from where the data is defined: a table's columns from the Drizzle schema (`$inferSelect`, `$inferInsert`, narrowed with `Pick` to the columns a function reads), a query's rows from the query function, data from outside the code (a JSON fixture, a job's error, a model's output) from the Zod schema it is parsed with. The module that owns a function exports the names of the types others need (`Run`, `RunClaim`, `Source`), so no caller digs them out with `ReturnType`. Casts (`as`), `!` and `any` are not used; a runtime check that proves a type is a type guard. `lint/types.js` rejects all three and the digging, and its messages say what to write instead.
- **Turned down:** writing row types by hand (a second copy of the schema that can drift from it); `as` for JSON fixtures (TypeScript reads `"read"` in a JSON file as `string`, and a cast would accept a file of any shape); `noUncheckedIndexedAccess`, which reports 71 places, mostly `const [row] = ...` after a lookup by id that always finds the row.
- **Costs:** a fixture is parsed when fake mode loads; a few Zod schemas exist only to check data the code already trusts, such as the test server's port.
- **Revisit when:** a cast is the only way to type a library's value; then disable the rule on that line with a comment that says why.

## Shared model settings live in `src/models.ts`

- **Chose:** what more than one feature uses to call a model sits in `src/models.ts`: the modes (`fake`, `claude`, `live`), the internal model that reads claims and picks pages, and the fake model for tests and fake mode. Each feature's `models.ts` keeps its own instructions and steps; `src/runs/models.ts` keeps the tracked models. Whether a page is on the brand's site is decided by `getSources`, so the run page and later checks read the same answer.
- **Costs:** one more top-level file.

## Each step queues the next one itself

- **Chose:** a step ends in one transaction that stores its result and queues the next step through a function of the next feature: `runs.ts` calls `queueExtraction`, `claims.ts` calls `queuePicking`, `sources.ts` calls `queueCheck`. A schema refers back to earlier steps' tables, and a call goes forward to the next step, so neighbouring features know each other in both directions. A step's status is a column on the row it is about (`runs.claimsStatus`, `answers.claimsStatus`, `sources.checkStatus`), declared with that row's table and written by the step. A step's checking job is in `<feature>/<step>.ts` when the feature also has rules computed at read time, so `verdicts/check.ts` writes quotes and `verdicts/verdicts.ts` turns them into verdicts.
- **Turned down:** the worker passing each step its next step as a function, so features import only backwards and the order sits in one place: the reader of `runs.ts` would see `next(tx, id)` and have to open the worker to learn what comes after an answer. Status enums in each feature's schema: the schemas would import each other in a circle. A table of step statuses per run: a migration and a join on every read, for the declaration to sit in another file.
- **Costs:** changing the order of the steps means editing the features on both sides; `claims.ts` decides whether there are pages to choose (`sourcesStatus` is done when no answer states a claim).
- **Revisit when:** a step becomes optional or its order changes per project, or a second consumer needs to know an answer is done; then a step publishes an event and the next one subscribes.

## Each page is checked in one call for all the run's claims

- **Chose:** once a page is read, the same transaction queues one job that checks it against all of the run's claims, eight pages at a time, with the retries and dead letter queue of reading. A page on another site that never names the brand is not checked and costs nothing; every page on the brand's site is checked. The model quotes the page and gives each quote a stance; the code keeps a quote only if the page's text contains it exactly, and drops quotes for claims that do not exist.
- **Turned down:** one call per claim and page: 24 claims and 34 pages are 816 calls instead of 34, each repeating the page. One job for the whole run after the last page: a retry would check every page again. Quote matching that ignores quotes, dashes and markdown: 7 of 478 quotes were lost, all on one page written in markdown that bolds its words with `**`, and the eval lost up to 11 quotes and three verdicts there. Reading a page now drops `**`, so its text is what a person sees and the exact match finds those quotes.
- **Costs:** a long page (the changelog, about 15,000 tokens) is read once with every claim, so a claim may be missed among many.
- **Revisit when:** the exact match loses more than 1 quote in 20; then match after normalizing quotes, dashes and `*`.

## The check answers for every claim

- **Chose:** the model returns every claim number it was given, each with its quotes, and an empty list for a claim the page does not speak to. If a number is missing, the check throws and the queue checks the page again, up to twice; then the page shows as not checked, with the claims left out. About 1 call in 40 had returned quotes for one claim only, in an answer that was valid otherwise, and the code could not tell that from a page that says little.
- **Turned down:** fewer claims per call (more calls, each repeating the page); accepting such answers and listing them as a known limit.
- **Costs:** about 10 more output tokens per claim, around $0.0002 a page and $0.02 for the pages of a live run; a page whose check keeps leaving out claims is not checked at all.

## A page check streams and may take ten minutes

- **Chose:** the check streams the model's answer, and a job of any queue may run for ten minutes before the queue retries it. In the first live run (204 claims, 34 pages) a check took 85 to 118 seconds: two long pages ran past the old two-minute limit, and on three the connection closed while the model was still thinking, each time through both retries. Anthropic advises streaming for long requests, so the connection is never idle. Migrating applies the queue settings to queues that already exist, not only to new ones.
- **Turned down:** fewer claims per call (more calls, each repeating the page); medium effort (the eval was measured at high); the Message Batches API, which is half the price and is collected later by id, but finishes on its own schedule, often within an hour: it fits scheduled checks, not a run someone is waiting for.
- **Costs:** a call whose connection drops cannot be picked up again, so the queue checks the whole page again; a job that hangs is retried only after ten minutes.

## Pages are checked by Claude Haiku 5.5 at high effort

- **Chose:** `judgeModel` in `src/verdicts/models.ts`, with "Think the problem through before you answer." like the other prompts. The instructions say that a page may describe several offerings (plans for agencies next to plans for brands) and that a passage contradicts a claim only about the same offering. Compared one request at a time on Peec AI's pricing page against 24 claims from the fake answers:

  |                  | Haiku medium | Haiku high | Sonnet medium | Opus medium |
  | ---------------- | ------------ | ---------- | ------------- | ----------- |
  | Cost             | $0.004       | $0.007     | $0.027        | $0.082      |
  | Seconds          | 25           | 49         | 8             | 22          |
  | Real conflict    | found        | found      | missed        | found       |
  | Quotes not found | 0            | 0          | 0             | 0           |

  The real conflict: "Perplexity only through add-ons or Enterprise", which the page contradicts. Sonnet did not think at all; Opus thought and quoted best; Haiku at high effort agreed with Opus on the contested claims. All 34 saved pages cost $0.12 at high effort and took under 2 minutes eight at a time.

- **Turned down:** Opus, about 12 times the cost of Haiku high for slightly better quotes; Sonnet, which skips thinking here.
- **Costs:** about $0.10 for the pages of a fake run. Pages about several offerings still produce arguable contradictions: on the agency pricing page, "only through add-ons or Enterprise" is contradicted by an agency plan that includes it.

## The code turns quotes into verdicts

- **Chose:** the model gives each quote a stance (supports, contradicts or related), and the code derives the page's verdict: only supporting quotes is Supports, only contradicting is Contradicts, both is Mixed, none is Nothing relevant. The claim's outcome comes from the brand's own pages when one of them Supports or Contradicts it, otherwise from other sites: Contradicts with no Supports is Conflicting, Supports with no Contradicts is Confirmed, and other sites that disagree with each other leave it Inconclusive. Such claims come first among the Inconclusive ones, with a note that the brand's own pages say nothing, so the brand sees which facts to publish. Mixed decides neither way. Only quotes, stances and each page's check status are stored; verdicts, outcomes, Needs update and accuracy are computed when the run page opens.
- **Turned down:** the model labelling each page: it would have to be trusted for a label the quotes already decide, and a dropped quote could not change it. All sites counting equally: in the saved run 7 of 11 conflicts came from third-party pages quoting old or euro prices against the brand's current pricing page. Mixed counting as Conflicting: a page with plans for two kinds of customers made most claims about it conflicting. Any other site's Contradicts making a claim Conflicting: in two trial runs one contradicting review out of up to 20 made 28 of 106 claims Conflicting where the brand's site said nothing, such as a free trial that 14 reviews confirmed.
- **Costs:** an outdated brand page wins over a correct review; a claim is Inconclusive when its pages only relate to it; an AI error that one review repeats is Inconclusive, not Conflicting, when the brand's site is silent.

## Needs update flags brand pages that disagree

- **Chose:** a claim needs an update when pages on the brand's site hold both a quote that supports it and one that contradicts it, on two pages or on the same page. Flags are grouped by the pages involved, since one stale page usually causes several, and show both quotes with each page's date; the app does not decide which page is right.
- **Turned down:** flagging pages whose verdict is Contradicts or Mixed: it missed the one real inconsistency in the saved site (the AI instructions page says all plans cover every model by default, the pricing page says "Choose 3 models"), because that page was Mixed.
- **Costs:** a claim that is true of one plan and false of another can be flagged although no page is out of date.

## Accuracy counts statements

- **Chose:** accuracy is the share of statements that are confirmed, per model and overall. A statement is one claim stated as fact in one answer: an answer that states a claim twice counts once. Conflicting and inconclusive statements are shown next to it.
- **Turned down:** the share of distinct claims, which gives a fact repeated by every answer the weight of one said once.
- **Costs:** inconclusive statements lower accuracy although nothing contradicts them; with few pages a model's accuracy says more about what was read than about the model.

## A quote is checked on our copy of the page

- **Chose:** each quote links to a page of the app that shows the stored text around it, the quote highlighted, and a link to the original page.
- **Turned down:** a link to the original with a text fragment (`#:~:text=`): table rows are stored with their cells joined by " | ", which the live page does not contain, and the page may have changed since the run.
- **Costs:** the reader trusts our copy of the page, read at the time of the run.

## Fake checks are saved real ones

- **Chose:** in fake mode the check returns the quotes Claude Haiku at high effort gave for the 34 saved pages that are on Peec AI's site or name it (`src/verdicts/fake-evidence.json`), matched to the run's claims by their text. The code checks still run on them.
- **Costs:** fake verdicts exist only for claims worded as in the saved answers.

## Every model call records its cost

- **Chose:** each step that calls a model (answer, reading claims, grouping, picking pages, checking a page) stores what the call cost in `model_calls`, in the same transaction that saves its result, and the run page sums it per step and model. A Gateway call costs what the Gateway bills (`providerMetadata.gateway.cost`, web searches included). A Claude call is priced from its tokens and web searches with Anthropic's prices for Claude Haiku 5.5 in `src/costs/costs.ts` ($0.10 and $0.50 per million input and output tokens, five times that for prompts over 100,000 tokens, $0.01 a search). Fake calls cost nothing.
- **Turned down:** reading the costs off the Gateway and Anthropic dashboards (they cannot tell one run from another); a cost column on each table a step writes (five columns on three tables instead of one table).
- **Costs:** a call whose result is thrown away (an error after it returned, a retry) is paid but not recorded, so a run with retries costs a little more than shown. A Claude model without a price there fails its step at once instead of counting as free; switching the internal model means adding its price.

## A labelled eval for the check

- **Chose:** `pnpm eval` checks 5 saved pages of Peec AI's site and one old review against the 24 saved claims, in one real call per page as a run does, and compares each page's verdict with 67 verdicts labelled by hand from the page text (`eval/judge-cases.json`, each with the line that decides it). A label says what a brand manager would act on: a claim that is broadly true is Supports, not Mixed over a detail, and a page about plans for another kind of customer is Nothing relevant. It reports the pairs that disagree with their quotes, any unlabelled pair the check found something in (so it can be labelled), agreement per expected verdict, outcomes and Needs update by the app's own rules with unlabelled pairs counted as Nothing relevant, quotes dropped, claims left out, and the cost. The pairs include known traps: agency plans that share a price with brand plans, "only" claims a single plan refutes, a coarse claim about "standard plans", a page that lists "Perplexity" without saying which plan has it, a page that contradicts itself on how many models a plan includes, and an old review with euro prices.
- **Turned down:** running it in CI (it calls a paid model and its answers vary); a labelled set for claim extraction, which needs the full list of claims expected from each answer.
- **Costs:** about $0.04 a run on Anthropic credits. Six pages and one brand say little about other brands; the labels are one person's reading.
- **Revisit when:** a prompt or the judge model changes; add the pages behind a wrong verdict found in a demo.

## A run is read in tabs, laid out like Promptwatch

- **Chose:** a side menu (projects, then the project's Prompts, Runs and Settings) and, for a run, four tabs: Overview (summary figures, brands by visibility, accuracy by model, the claims to fix first), Claims (filtered by outcome), Answers (one row each, opened in place) and Sources (pages read, and the cost). Each claim has its own page with the verdict and the quotes that decide it, the brand's own pages first. The layout follows Promptwatch's own screens, so a brand manager who knows them reads it at once. The few shared pieces (button, panel, table, figure, badge, tabs) are small components in `src/app/components.tsx`.
- **Turned down:** one long page with every section (it no longer fit: a real run has about a hundred claims); a component library such as shadcn/ui (a dozen components here do not need a generator, its own styles and Radix).
- **Costs:** each tab loads the whole run again and computes the verdicts, a few dozen milliseconds on a real run.

## One comparison first, the rest on request

- **Chose:** the claim page opens with what the AI said next to the one quote that decides it (the brand's site when it decides, otherwise other sites), under the verdict in one sentence; every page that settles the claim follows as one line, the brand's site first, and pages that do not settle it stay folded. A Needs update card shows one claim with the page that says yes and the page that says no; the other claims about the same pages open on request. A page is named by its short address (`peec.ai/pricing` on the brand's site, the domain elsewhere), not its title. Answers are rendered from their markdown with `react-markdown` and `remark-gfm`, which do not run HTML from the answer.
- **Turned down:** a card per page with all its quotes (a real claim has a dozen pages, and the eye has nowhere to start); stripping markdown to plain text (tables become unreadable).
- **Costs:** the quote at the top is the first deciding one, not necessarily the clearest; two more dependencies.
