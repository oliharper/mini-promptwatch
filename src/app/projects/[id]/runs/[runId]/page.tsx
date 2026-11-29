import { notFound } from "next/navigation";
import { countClaims, getClaims } from "../../../../../claims/claims.ts";
import { isNamed, visibility } from "../../../../../mentions/mentions.ts";
import { getProject } from "../../../../../projects/projects.ts";
import { trackedModels } from "../../../../../runs/models.ts";
import { isOnSite } from "../../../../../sources/site.ts";
import { getSources } from "../../../../../sources/sources.ts";
import { getRun } from "../../../../../runs/runs.ts";
import type { answers } from "../../../../../runs/schema.ts";
import { TextLink, Time } from "../../../../components.tsx";
import { RefreshEvery } from "./refresh-every.tsx";

export default async function RunPage({ params }: PageProps<"/projects/[id]/runs/[runId]">) {
  const { id, runId } = await params;
  const run = await getRun(id, runId);
  const project = await getProject(id);
  if (!run || !project) notFound();
  const runClaims = await getClaims(runId);
  const runSources = await getSources(runId);
  const brands = [
    { name: project.brandName, otherNames: project.otherNames },
    ...project.competitors.map((name) => ({ name })),
  ];
  const byPrompt = Map.groupBy(run.answers, (answer) => answer.promptText);
  const waiting = run.answers.filter((answer) => answer.status === "pending").length;
  const failed = run.answers.filter((answer) => answer.status === "failed").length;
  const isReading =
    run.claimsStatus === "done" &&
    (run.sourcesStatus === "pending" || runSources.some((source) => source.status === "pending"));

  return (
    <main>
      <TextLink href={`/projects/${id}`}>Back to the project</TextLink>
      <h1 className="mt-6 text-3xl font-bold">
        Run of <Time date={run.createdAt} />
      </h1>
      {(run.claimsStatus === "pending" || isReading) && <RefreshEvery seconds={3} />}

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

      <h2 className="mt-8 text-xl font-bold">Claims</h2>
      <Claims run={run} runClaims={runClaims} brand={project.brandName} />

      <h2 className="mt-8 text-xl font-bold">Sources</h2>
      <Sources run={run} runSources={runSources} project={project} />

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

type Run = NonNullable<Awaited<ReturnType<typeof getRun>>>;

type ClaimsProps = {
  run: Run;
  runClaims: Awaited<ReturnType<typeof getClaims>>;
  brand: string;
};

function Claims({ run, runClaims, brand }: ClaimsProps) {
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
  const counted = countClaims(runClaims, run.answers);
  if (counted.length === 0) {
    return <p className="text-neutral-500">The answers state no facts about {brand}.</p>;
  }

  return (
    <>
      <p className="mb-4 text-neutral-500">
        Facts about {brand} that the answers state, and how many answers of each model state each
        one, out of the answers checked for claims. An answer is unsure when it presents the fact as
        uncertain, disputed or out of date. Open a claim to see where each answer says it.
      </p>
      <table>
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
          {counted.map((claim) => (
            <tr key={claim.id} className="border-t border-neutral-300 align-top">
              <td className="py-2 pr-4">
                <details>
                  <summary className="cursor-pointer">{claim.text}</summary>
                  <ul className="mt-2 grid gap-2">
                    {claim.mentions.map((mention) => (
                      <li key={mention.mentionId}>
                        <blockquote className="border-l-4 border-neutral-300 pl-3">
                          {mention.quote}
                        </blockquote>
                        <p className="text-neutral-500">
                          {modelName(mention.trackedModel)} · {mention.promptText}
                          {mention.unsure && " · unsure"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </details>
              </td>
              {claim.perModel.map(({ stated, unsure, checked }, index) => (
                <td key={trackedModels[index].id} className="px-4 py-2 whitespace-nowrap">
                  {stated} of {checked}
                  {unsure > 0 && ` · ${unsure} unsure`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

type Source = Awaited<ReturnType<typeof getSources>>[number];

type SourcesProps = {
  run: Run;
  runSources: Source[];
  project: { brandName: string; websiteUrl: string };
};

function Sources({ run, runSources, project }: SourcesProps) {
  const brand = project.brandName;
  const onBrandSite = (source: Source) => isOnSite(addressOf(source), project.websiteUrl);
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
      <SourceList title={`On ${brand}'s site`} sources={runSources.filter(onBrandSite)} />
      <SourceList
        title="On other sites"
        sources={runSources.filter((source) => !onBrandSite(source))}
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
            <TextLink href={addressOf(source)}>{addressOf(source)}</TextLink>{" "}
            <span className="text-neutral-500">· {sourceState(source)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const addressOf = (source: Source) => source.finalUrl ?? source.url;

function sourceState(source: Source) {
  if (source.status === "pending") return "Reading…";
  if (source.status === "failed") return `Not read: ${source.error}`;
  return [source.title, source.published ?? "no date"].filter(Boolean).join(" · ");
}

function modelName(id: string) {
  return trackedModels.find((model) => model.id === id)?.name ?? id;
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
