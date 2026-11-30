import { notFound } from "next/navigation";
import { countClaims, getClaims, type CountedClaim } from "#claims/claims.ts";
import { getCosts } from "#costs/costs.ts";
import { isNamed, visibility } from "#mentions/mentions.ts";
import { getProject } from "#projects/projects.ts";
import { modelName, trackedModels } from "#runs/models.ts";
import { getSources, type Source } from "#sources/sources.ts";
import { getRun, type Run } from "#runs/runs.ts";
import type { answers } from "#runs/schema.ts";
import {
  accuracy,
  getEvidence,
  judgeClaims,
  type JudgedClaim,
  needsUpdate,
  type Outcome,
} from "#verdicts/verdicts.ts";
import { TextLink, Time } from "#app/components.tsx";
import { RefreshEvery } from "./refresh-every.tsx";
import { CostTable } from "./costs.tsx";
import { AccuracyTable, NeedsUpdate, PagesSay } from "./verdicts.tsx";

export default async function RunPage({ params }: PageProps<"/projects/[id]/runs/[runId]">) {
  const { id, runId } = await params;
  const run = await getRun(id, runId);
  const project = await getProject(id);
  if (!run || !project) notFound();
  const runClaims = await getClaims(runId);
  const runSources = await getSources(runId);
  const judged = judgeClaims(
    countClaims(runClaims, run.answers),
    runSources,
    await getEvidence(runId),
  );
  const costs = await getCosts(runId);
  const quoteHref = `/projects/${id}/runs/${runId}/quotes`;
  const brands = [
    { name: project.brandName, otherNames: project.otherNames },
    ...project.competitors.map((name) => ({ name })),
  ];
  const byPrompt = Map.groupBy(run.answers, (answer) => answer.promptText);
  const waiting = run.answers.filter((answer) => answer.status === "pending").length;
  const failed = run.answers.filter((answer) => answer.status === "failed").length;
  const isChecking =
    run.claimsStatus === "done" &&
    (run.sourcesStatus === "pending" ||
      runSources.some((source) => source.checkStatus === "pending"));

  return (
    <main>
      <TextLink href={`/projects/${id}`}>Back to the project</TextLink>
      <h1 className="mt-6 text-3xl font-bold">
        Run of <Time date={run.createdAt} />
      </h1>
      {(run.claimsStatus === "pending" || isChecking) && <RefreshEvery seconds={1} />}

      <h2 className="mt-8 text-xl font-bold">Visibility</h2>
      <p className="mb-4 text-neutral-500">
        Answers that name each brand, out of the answers received. Not counted: {failed} failed,{" "}
        {waiting} waiting.
      </p>
      <table>
        <thead>
          <tr>
            <th />
            {trackedModels.map((model) => (
              <th key={model.id} scope="col" className="px-4 py-2 text-left">
                {model.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibility(run.answers, brands).map(({ name, perModel }) => (
            <tr key={name} className="border-t border-neutral-300">
              <th scope="row" className="py-2 pr-4 text-left">
                {name}
              </th>
              {perModel.map(({ named, answered }, index) => (
                <td key={trackedModels[index].id} className="px-4 py-2">
                  {answered === 0
                    ? "No answers"
                    : `${named} of ${answered} · ${Math.round((named / answered) * 100)}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {judged.length > 0 && (
        <>
          <h2 className="mt-8 text-xl font-bold">Accuracy</h2>
          <p className="mb-4 text-neutral-500">
            Share of the claims each model states as fact that the pages confirm. A claim counts
            once for each answer that states it.
            {isChecking && " The pages are still being checked, so this may change."}
          </p>
          <AccuracyTable accuracy={accuracy(judged)} />
        </>
      )}

      <h2 className="mt-8 text-xl font-bold">Cost</h2>
      <p className="mb-4 text-neutral-500">
        What the model calls of this run cost, as billed by Vercel AI Gateway or priced from
        Anthropic's token prices. Calls that failed are not counted.
      </p>
      <CostTable costs={costs} />

      <h2 className="mt-8 text-xl font-bold">Claims</h2>
      <Claims
        run={run}
        judged={judged}
        isChecking={isChecking}
        brand={project.brandName}
        quoteHref={quoteHref}
      />

      {judged.length > 0 && (
        <>
          <h2 className="mt-8 text-xl font-bold">Needs update</h2>
          <NeedsUpdate
            flags={needsUpdate(judged)}
            brand={project.brandName}
            quoteHref={quoteHref}
          />
        </>
      )}

      <h2 className="mt-8 text-xl font-bold">Sources</h2>
      <Sources run={run} runSources={runSources} brand={project.brandName} />

      {[...byPrompt].map(([prompt, promptAnswers]) => (
        <section key={prompt} className="mt-8">
          <h2 className="text-xl font-bold">{prompt}</h2>
          {promptAnswers.map((answer) => (
            <Answer
              key={answer.id}
              answer={answer}
              brand={project.brandName}
              otherNames={project.otherNames}
              competitors={project.competitors}
            />
          ))}
        </section>
      ))}
    </main>
  );
}

type ClaimsProps = {
  run: Run;
  judged: JudgedClaim<CountedClaim>[];
  isChecking: boolean;
  brand: string;
  quoteHref: string;
};

const OUTCOMES: Outcome[] = ["Conflicting", "Inconclusive", "Confirmed"];

function Claims({ run, judged, isChecking, brand, quoteHref }: ClaimsProps) {
  if (run.claimsStatus === "pending") {
    const checked = run.answers.filter((answer) => answer.claimsStatus !== "pending").length;
    return (
      <p className="text-neutral-500">
        Finding claims about {brand}… {checked} of {run.answers.length} answers checked.
      </p>
    );
  }
  if (run.claimsStatus === "failed") {
    return <p className="text-red-700">Grouping claims failed: {run.claimsError}</p>;
  }
  if (judged.length === 0) {
    return <p className="text-neutral-500">The answers state no facts about {brand}.</p>;
  }

  return (
    <>
      <p className="mb-4 text-neutral-500">
        Facts about {brand} that the answers state, and how many answers of each model state each
        one, out of the answers checked for claims. A claim is confirmed or conflicting by what{" "}
        {brand}
        &apos;s own pages say about it, or by other sites when its own pages settle nothing and
        those sites agree. Open a claim to see where each answer says it and what each page says.
      </p>
      {isChecking && (
        <>
          <p className="text-neutral-500">Checking the claims against the pages…</p>
          <ClaimTable claims={judged} quoteHref={quoteHref} label="All" brand={brand} />
        </>
      )}
      {!isChecking &&
        OUTCOMES.map((outcome) => {
          const grouped = judged
            .filter((claim) => claim.outcome === outcome)
            .toSorted((a, b) => Number(b.otherSitesDisagree) - Number(a.otherSitesDisagree));
          return (
            <details key={outcome} open={outcome === "Conflicting"} className="mt-2">
              <summary className="cursor-pointer font-bold">
                {outcome}: {grouped.length} {grouped.length === 1 ? "claim" : "claims"}
              </summary>
              {grouped.length > 0 && (
                <ClaimTable claims={grouped} quoteHref={quoteHref} label={outcome} brand={brand} />
              )}
            </details>
          );
        })}
    </>
  );
}

type ClaimTableProps = {
  claims: JudgedClaim<CountedClaim>[];
  quoteHref: string;
  label: string;
  brand: string;
};

function ClaimTable({ claims, quoteHref, label, brand }: ClaimTableProps) {
  return (
    <table aria-label={`${label} claims`} className="mt-2">
      <thead>
        <tr>
          <th scope="col" className="py-2 pr-4 text-left">
            Claim
          </th>
          {trackedModels.map((model) => (
            <th key={model.id} scope="col" className="px-4 py-2 text-left">
              {model.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {claims.map((claim) => (
          <tr key={claim.id} className="border-t border-neutral-300 align-top">
            <td className="py-2 pr-4">
              <details>
                <summary className="cursor-pointer">{claim.text}</summary>
                <h4 className="mt-2 font-bold">What the answers say</h4>
                <ul className="mt-2 grid gap-2">
                  {claim.mentions.map((mention) => (
                    <li key={mention.mentionId}>
                      <blockquote className="border-l-4 border-neutral-300 pl-3">
                        {mention.quote}
                      </blockquote>
                      <p className="text-neutral-500">
                        {modelName(mention.trackedModel)} · {mention.promptText}
                      </p>
                    </li>
                  ))}
                </ul>
                <PagesSay
                  sources={claim.sources}
                  silentSources={claim.silentSources}
                  quoteHref={quoteHref}
                />
              </details>
              {claim.otherSitesDisagree && (
                <p className="text-neutral-500">
                  Other sites disagree about it, and {brand}&apos;s own pages say nothing.
                </p>
              )}
            </td>
            {claim.perModel.map(({ stated, checked }, index) => (
              <td key={trackedModels[index].id} className="px-4 py-2 whitespace-nowrap">
                {stated} of {checked}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type SourcesProps = {
  run: Run;
  runSources: Source[];
  brand: string;
};

function Sources({ run, runSources, brand }: SourcesProps) {
  if (run.claimsStatus === "pending") {
    return <p className="text-neutral-500">Pages are chosen once the claims are found.</p>;
  }
  if (run.claimsStatus === "failed") {
    return <p className="text-neutral-500">No claims, so no pages were chosen.</p>;
  }
  if (run.sourcesStatus === "pending") {
    return <p className="text-neutral-500">Choosing pages on {brand}&apos;s site…</p>;
  }
  if (run.sourcesStatus === "failed") {
    return <p className="text-red-700">Choosing pages failed: {run.sourcesError}</p>;
  }
  if (runSources.length === 0) {
    return <p className="text-neutral-500">No pages were read.</p>;
  }

  return (
    <>
      <p className="text-neutral-500">
        Pages the claims are checked against: pages on {brand}&apos;s site chosen for the claims,
        and the pages the answers with claims cite.
      </p>
      <SourceList
        title={`On ${brand}'s site`}
        sources={runSources.filter((source) => source.onBrandSite)}
      />
      <SourceList
        title="On other sites"
        sources={runSources.filter((source) => !source.onBrandSite)}
      />
    </>
  );
}

function SourceList({ title, sources }: { title: string; sources: Source[] }) {
  const read = sources.filter((source) => source.status === "read").length;

  return (
    <section aria-label={title}>
      <h3 className="mt-4 font-bold">
        {title}: {read} of {sources.length} read
      </h3>
      <ul className="mt-2 grid gap-1 break-all">
        {sources.map((source) => (
          <li key={source.id}>
            <TextLink href={source.address}>{source.address}</TextLink>{" "}
            <span className="text-neutral-500">· {sourceState(source)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function sourceState(source: Source) {
  if (source.status === "pending") return "Reading…";
  if (source.status === "failed") return `Not read: ${source.error}`;
  return [source.title, source.published ?? "no date", checkState(source)]
    .filter(Boolean)
    .join(" · ");
}

function checkState(source: Source) {
  if (source.checkStatus === "pending") return "Checking…";
  if (source.checkStatus === "failed") return `Not checked: ${source.checkError}`;
  if (source.checkStatus === "skipped") return "Not checked: does not name the brand";
}

type AnswerProps = {
  answer: typeof answers.$inferSelect;
  brand: string;
  otherNames: string[];
  competitors: string[];
};

function Answer({ answer, brand, otherNames, competitors }: AnswerProps) {
  const name = modelName(answer.trackedModel);

  return (
    <article aria-label={name} className="mt-4 rounded-md border border-neutral-300 p-4">
      <h3 className="font-bold">{name}</h3>
      {answer.status === "pending" && <p className="text-neutral-500">Waiting for the answer…</p>}
      {answer.status === "failed" && <p className="text-red-700">Failed: {answer.error}</p>}
      {answer.status === "done" && (
        <>
          <p className="text-neutral-500">Answered by {answer.answeredBy}</p>
          <Mentions
            text={answer.text ?? ""}
            brand={brand}
            otherNames={otherNames}
            competitors={competitors}
          />
          {answer.claimsStatus === "failed" && (
            <p className="text-red-700">Claims failed: {answer.claimsError}</p>
          )}
          <details className="my-2">
            <summary className="cursor-pointer">Answer</summary>
            <p className="mt-2 whitespace-pre-wrap">{answer.text}</p>
          </details>
          <h4 className="font-bold">Cited pages</h4>
          {answer.citations?.length ? (
            <ul className="grid gap-1 break-all">
              {answer.citations.map((citation) => (
                <li key={citation.url}>
                  <TextLink href={citation.url}>{citation.url}</TextLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-500">None</p>
          )}
        </>
      )}
    </article>
  );
}

function Mentions({
  text,
  brand,
  otherNames,
  competitors,
}: {
  text: string;
  brand: string;
  otherNames: string[];
  competitors: string[];
}) {
  const named = competitors.filter((competitor) => isNamed(text, competitor));

  return (
    <>
      <p className="mt-2 font-bold">
        {isNamed(text, brand, ...otherNames) ? `${brand} named` : `${brand} not named`}
      </p>
      {competitors.length > 0 && (
        <p>Competitors named: {named.length ? named.join(", ") : "none"}</p>
      )}
    </>
  );
}
