import { notFound } from "next/navigation";
import { isNamed, visibility } from "../../../../../mentions/mentions.ts";
import { getProject } from "../../../../../projects/projects.ts";
import { trackedModels } from "../../../../../runs/models.ts";
import { getRun } from "../../../../../runs/runs.ts";
import type { answers } from "../../../../../runs/schema.ts";
import { TextLink, Time } from "../../../../components.tsx";
import { RefreshEvery } from "./refresh-every.tsx";

export default async function RunPage({ params }: PageProps<"/projects/[id]/runs/[runId]">) {
  const { id, runId } = await params;
  const run = await getRun(id, runId);
  const project = await getProject(id);
  if (!run || !project) notFound();
  const names = [project.brandName, ...project.competitors];
  const byPrompt = Map.groupBy(run.answers, (answer) => answer.promptText);
  const waiting = run.answers.filter((answer) => answer.status === "pending").length;
  const failed = run.answers.filter((answer) => answer.status === "failed").length;

  return (
    <main>
      <TextLink href={`/projects/${id}`}>Back to the project</TextLink>
      <h1 className="mt-6 text-3xl font-bold">
        Run of <Time date={run.createdAt} />
      </h1>
      {waiting > 0 && <RefreshEvery seconds={3} />}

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
          {visibility(run.answers, names).map(({ name, perModel }) => (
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

      {[...byPrompt].map(([prompt, promptAnswers]) => (
        <section key={prompt} className="mt-8">
          <h2 className="text-xl font-bold">{prompt}</h2>
          {promptAnswers.map((answer) => (
            <Answer
              key={answer.id}
              answer={answer}
              brand={project.brandName}
              competitors={project.competitors}
            />
          ))}
        </section>
      ))}
    </main>
  );
}

type AnswerProps = {
  answer: typeof answers.$inferSelect;
  brand: string;
  competitors: string[];
};

function Answer({ answer, brand, competitors }: AnswerProps) {
  const name =
    trackedModels.find((model) => model.id === answer.trackedModel)?.name ?? answer.trackedModel;

  return (
    <article aria-label={name} className="mt-4 rounded-md border border-neutral-300 p-4">
      <h3 className="font-bold">{name}</h3>
      {answer.status === "pending" && <p className="text-neutral-500">Waiting for the answer…</p>}
      {answer.status === "failed" && <p className="text-red-700">Failed: {answer.error}</p>}
      {answer.status === "done" && (
        <>
          <p className="text-neutral-500">Answered by {answer.answeredBy}</p>
          <Mentions text={answer.text ?? ""} brand={brand} competitors={competitors} />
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
  competitors,
}: {
  text: string;
  brand: string;
  competitors: string[];
}) {
  const named = competitors.filter((competitor) => isNamed(text, competitor));

  return (
    <>
      <p className="mt-2 font-bold">
        {isNamed(text, brand) ? `${brand} named` : `${brand} not named`}
      </p>
      {competitors.length > 0 && (
        <p>Competitors named: {named.length ? named.join(", ") : "none"}</p>
      )}
    </>
  );
}
