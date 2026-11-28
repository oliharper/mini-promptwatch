import { notFound } from "next/navigation";
import { trackedModels } from "../../../../../runs/models.ts";
import { getRun } from "../../../../../runs/runs.ts";
import type { answers } from "../../../../../runs/schema.ts";
import { TextLink, Time } from "../../../../components.tsx";
import { RefreshEvery } from "./refresh-every.tsx";

export default async function RunPage({ params }: PageProps<"/projects/[id]/runs/[runId]">) {
  const { id, runId } = await params;
  const run = await getRun(id, runId);
  if (!run) notFound();
  const byPrompt = Map.groupBy(run.answers, (answer) => answer.promptText);
  const waiting = run.answers.some((answer) => answer.status === "pending");

  return (
    <main>
      <TextLink href={`/projects/${id}`}>Back to the project</TextLink>
      <h1 className="mt-6 text-3xl font-bold">
        Run of <Time date={run.createdAt} />
      </h1>
      {/* The worker saves answers as the models reply; the page reloads them until all are in. */}
      {waiting && <RefreshEvery seconds={3} />}

      {[...byPrompt].map(([prompt, promptAnswers]) => (
        <section key={prompt} className="mt-8">
          <h2 className="text-xl font-bold">{prompt}</h2>
          {promptAnswers.map((answer) => (
            <Answer key={answer.id} answer={answer} />
          ))}
        </section>
      ))}
    </main>
  );
}

function Answer({ answer }: { answer: typeof answers.$inferSelect }) {
  const name = trackedModels.find((model) => model.id === answer.model)?.name ?? answer.model;

  return (
    <article aria-label={name} className="mt-4 rounded-md border border-neutral-300 p-4">
      <h3 className="font-bold">{name}</h3>
      {answer.status === "pending" && <p className="text-neutral-500">Waiting for the answer…</p>}
      {answer.status === "failed" && <p className="text-red-700">Failed: {answer.error}</p>}
      {answer.status === "done" && (
        <>
          <p className="text-neutral-500">Answered by {answer.modelId}</p>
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
