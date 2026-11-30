import type { Outcome } from "#verdicts/verdicts.ts";
import { Stat, Stats } from "#app/components.tsx";
import { loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";
import { claimsState, ClaimTable } from "#app/projects/[id]/runs/[runId]/verdicts.tsx";

const filters: { outcome: Outcome; dot: "red" | "amber" | "green" }[] = [
  { outcome: "Conflicting", dot: "red" },
  { outcome: "Inconclusive", dot: "amber" },
  { outcome: "Confirmed", dot: "green" },
];

export default async function ClaimsPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/runs/[runId]/claims">) {
  const { id, runId } = await params;
  const { status } = await searchParams;
  const loaded = await loadRun(id, runId);
  const { judged, isChecking, href } = loaded;
  const chosen = filters.find(({ outcome }) => outcome.toLowerCase() === status)?.outcome;
  const shown = chosen ? judged.filter((claim) => claim.outcome === chosen) : judged;

  return (
    <RunFrame
      loaded={loaded}
      tab="claims"
      description={`Facts about ${loaded.project.brandName} that the answers state, checked against ${loaded.project.brandName}'s own pages first and other sites when its pages say nothing`}
    >
      {claimsState(loaded) ?? (
        <>
          <Stats label="Claims by status">
            <Stat
              label="All claims"
              value={judged.length}
              href={`${href}/claims`}
              active={!chosen}
            />
            {filters.map(({ outcome, dot }) => (
              <Stat
                key={outcome}
                label={outcome}
                dot={dot}
                value={
                  isChecking ? "…" : judged.filter((claim) => claim.outcome === outcome).length
                }
                href={`${href}/claims?status=${outcome.toLowerCase()}`}
                active={chosen === outcome}
              />
            ))}
          </Stats>
          {isChecking && (
            <p className="mt-4 text-neutral-500">Checking the claims against the pages…</p>
          )}
          <div className="mt-4">
            <ClaimTable label={`${chosen ?? "All"} claims`} claims={shown} loaded={loaded} />
          </div>
        </>
      )}
    </RunFrame>
  );
}
