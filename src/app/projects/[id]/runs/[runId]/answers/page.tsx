import { isNamed, namesBrand } from "#mentions/mentions.ts";
import { Badge, Cell, ModelChip, Table, TextLink } from "#app/components.tsx";
import { type LoadedRun, loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";
import { OutcomeBadge, siteName } from "#app/projects/[id]/runs/[runId]/verdicts.tsx";
import { AnswerLine, AnswerText } from "./answer-text.tsx";

export default async function AnswersPage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/answers">) {
  const { id, runId } = await params;
  const loaded = await loadRun(id, runId);
  const { project, run, judged } = loaded;

  return (
    <RunFrame
      loaded={loaded}
      tab="answers"
      description="Every answer of this run, one row each. Open an answer to read it in full."
    >
      <Table
        label="Answers"
        columns={[project.brandName, "Answer", "Model", "Competitors named", "Claims", "Cited"]}
      >
        {run.answers.map((answer) => (
          <AnswerRow
            key={answer.id}
            answer={answer}
            loaded={loaded}
            claims={judged.filter((claim) =>
              claim.statements.some((statement) => statement.answerId === answer.id),
            )}
          />
        ))}
      </Table>
    </RunFrame>
  );
}

type AnswerRowProps = {
  answer: LoadedRun["run"]["answers"][number];
  loaded: LoadedRun;
  claims: LoadedRun["judged"];
};

function AnswerRow({ answer, loaded, claims }: AnswerRowProps) {
  const { project } = loaded;
  const text = answer.text ?? "";
  const named = project.competitors.filter((competitor) => isNamed(text, competitor));

  return (
    <tr>
      <Cell>
        {answer.status !== "done" ? (
          <Badge tone="neutral">{answer.status === "pending" ? "Waiting" : "Failed"}</Badge>
        ) : namesBrand(text, project) ? (
          <Badge tone="green">Named</Badge>
        ) : (
          <Badge tone="neutral">Not named</Badge>
        )}
      </Cell>
      <Cell wide>
        <p className="text-xs text-neutral-500">{answer.promptText}</p>
        {answer.status === "pending" && <p className="text-neutral-500">Waiting for the answer…</p>}
        {answer.status === "failed" && <p className="text-red-700">Failed: {answer.error}</p>}
        {answer.status === "done" && (
          <details>
            <summary className="max-w-lg cursor-pointer truncate">
              <AnswerLine text={text} />
            </summary>
            <div className="mt-3">
              <AnswerText text={text} />
            </div>
            <p className="mt-3 text-xs text-neutral-500">Answered by {answer.answeredBy}</p>
            {answer.claimsStatus === "failed" && (
              <p className="mt-2 text-red-700">Claims failed: {answer.claimsError}</p>
            )}
            {claims.length > 0 && (
              <>
                <h3 className="mt-4 border-t border-neutral-100 pt-3 font-medium">
                  Claims about {project.brandName}
                </h3>
                <ul className="mt-2 grid gap-2">
                  {claims.map((claim) => (
                    <li key={claim.id} className="flex items-center gap-2">
                      {!loaded.isChecking && <OutcomeBadge outcome={claim.outcome} />}
                      <TextLink href={`${loaded.href}/claims/${claim.id}`}>{claim.text}</TextLink>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {answer.citations?.length ? (
              <p className="mt-3 flex flex-wrap gap-x-2 text-xs text-neutral-500">
                Cited:
                {answer.citations.map((citation) => (
                  <TextLink key={citation.url} href={citation.url}>
                    {siteName(citation.url)}
                  </TextLink>
                ))}
              </p>
            ) : null}
          </details>
        )}
      </Cell>
      <Cell>
        <ModelChip model={answer.trackedModel} />
      </Cell>
      <Cell>
        {named.length > 0 ? named.join(", ") : <span className="text-neutral-400">None</span>}
      </Cell>
      <Cell>{claims.length}</Cell>
      <Cell>{answer.citations?.length ?? 0}</Cell>
    </tr>
  );
}
