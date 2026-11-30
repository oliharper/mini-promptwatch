import { notFound } from "next/navigation";
import { countClaims, getClaims } from "#claims/claims.ts";
import { getProject } from "#projects/projects.ts";
import { getRun } from "#runs/runs.ts";
import { getSources } from "#sources/sources.ts";
import { getEvidence, judgeClaims, type Outcome } from "#verdicts/verdicts.ts";

const outcomeOrder: Outcome[] = ["Conflicting", "Inconclusive", "Confirmed"];

export async function loadRun(id: string, runId: string) {
  const run = await getRun(id, runId);
  const project = await getProject(id);
  if (!run || !project) notFound();
  const runSources = await getSources(runId);
  const judged = judgeClaims(
    countClaims(await getClaims(runId), run.answers),
    runSources,
    await getEvidence(runId),
  ).toSorted(
    (a, b) =>
      outcomeOrder.indexOf(a.outcome) - outcomeOrder.indexOf(b.outcome) ||
      Number(b.otherSitesDisagree) - Number(a.otherSitesDisagree),
  );
  const isChecking =
    run.claimsStatus === "done" &&
    (run.sourcesStatus === "pending" ||
      runSources.some((source) => source.checkStatus === "pending"));

  return { project, run, runSources, judged, isChecking, href: `/projects/${id}/runs/${runId}` };
}

export type LoadedRun = Awaited<ReturnType<typeof loadRun>>;
