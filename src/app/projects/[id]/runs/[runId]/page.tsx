import { getCosts } from "#costs/costs.ts";
import {
  type BrandVisibility,
  type PromptVisibility,
  visibility,
  visibilityByPrompt,
} from "#mentions/mentions.ts";
import { trackedModels } from "#runs/models.ts";
import { accuracy, type Accuracy, needsUpdate } from "#verdicts/verdicts.ts";
import {
  ButtonLink,
  Cell,
  ModelChip,
  NamedBadge,
  Panel,
  Stat,
  Stats,
  Table,
  TextLink,
} from "#app/components.tsx";
import { dollars, totalCost } from "./costs.tsx";
import { loadRun, type LoadedRun } from "./load-run.ts";
import { RunFrame } from "./run-frame.tsx";
import { claimsState, ClaimTable, NeedsUpdate } from "./verdicts.tsx";

const FIX_FIRST = 5;

export default async function RunOverviewPage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]">) {
  const { id, runId } = await params;
  const loaded = await loadRun(id, runId);
  const { project, run, judged } = loaded;
  const costs = await getCosts(runId);
  const [own, ...competitors] = visibility(run.answers, project);
  const ranked = [own, ...competitors.toSorted((a, b) => b.total.named - a.total.named)];
  const runAccuracy = accuracy(judged);
  const flags = needsUpdate(judged);
  const flaggedPages = new Set(flags.flatMap(({ pages }) => pages.map((page) => page.id)));
  const fixFirst = judged.filter(
    (claim) => claim.outcome === "Conflicting" || claim.otherSitesDisagree,
  );
  const conflicting = judged.filter((claim) => claim.outcome === "Conflicting").length;
  const calls = costs.reduce((sum, cost) => sum + cost.calls, 0);
  const prompts = new Set(run.answers.map((answer) => answer.promptText)).size;
  const checked = loaded.runSources.filter((source) => source.checkStatus === "done").length;
  const unchecked = loaded.runSources.filter(
    (source) => source.status === "failed" || source.checkStatus === "failed",
  ).length;

  return (
    <RunFrame
      loaded={loaded}
      tab="overview"
      description={`${prompts} prompts asked to ${trackedModels.length} models · ${judged.length} claims about ${project.brandName} checked against ${checked} pages`}
    >
      <Stats label="Summary">
        <Stat
          label="Visibility"
          value={percent(own.total.named, own.total.answered)}
          note={`${project.brandName} named in ${own.total.named} of ${own.total.answered} answers`}
        />
        <Stat
          label="Accuracy"
          value={percent(runAccuracy.total.confirmed, runAccuracy.total.stated)}
          note={`${runAccuracy.total.confirmed} of ${runAccuracy.total.stated} statements confirmed`}
        />
        <Stat
          label="Conflicting"
          dot="red"
          value={conflicting}
          note="claims the pages contradict"
        />
        <Stat
          label="Needs update"
          value={flaggedPages.size}
          note={`${project.brandName} pages that disagree`}
        />
        <Stat label="Cost" value={dollars(totalCost(costs), 2)} note={`${calls} model calls`} />
      </Stats>
      {unchecked > 0 && (
        <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-amber-800">
          {unchecked} of {loaded.runSources.length} pages could not be read or checked, so the
          verdicts leave out what they say.{" "}
          <TextLink href={`${loaded.href}/sources`}>See which →</TextLink>
        </p>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Panel title="Brands by visibility" note="Share of answers that name each brand">
            <BrandBars brands={ranked} />
          </Panel>
        </div>
        <div className="lg:col-span-2">
          <Panel title="Accuracy by model" note="Share of statements the pages confirm">
            <AccuracyByModel accuracy={runAccuracy} />
          </Panel>
        </div>
      </div>

      <div className="mt-4">
        <Panel
          title="Visibility by prompt"
          note={`Whether each answer names ${project.brandName}, and the competitors it names`}
        >
          <PromptTable prompts={visibilityByPrompt(run.answers, project)} />
        </Panel>
      </div>

      <div className="mt-4">
        <Panel
          title="Fix first"
          note={`Claims the pages contradict, then claims other sites disagree about while ${project.brandName}'s pages say nothing`}
          actions={
            judged.length > 0 && (
              <ButtonLink href={`${loaded.href}/claims`} variant="secondary">
                All {judged.length} claims →
              </ButtonLink>
            )
          }
        >
          <FixFirst loaded={loaded} claims={fixFirst} />
        </Panel>
      </div>

      {flags.length > 0 && (
        <div className="mt-4">
          <Panel
            title="Needs update"
            note={`Pages on ${project.brandName}'s site say different things about the same fact`}
          >
            <NeedsUpdate flags={flags} loaded={loaded} />
          </Panel>
        </div>
      )}
    </RunFrame>
  );
}

function percent(part: number, whole: number) {
  return whole === 0 ? "–" : width(part, whole);
}

function width(part: number, whole: number) {
  return `${whole === 0 ? 0 : Math.round((part / whole) * 100)}%`;
}

const brandColors = ["bg-blue-600", "bg-teal-500", "bg-amber-400", "bg-violet-500", "bg-rose-400"];

function BrandBars({ brands }: { brands: BrandVisibility[] }) {
  return (
    <table aria-label="Visibility" className="w-full">
      <thead className="text-left text-neutral-500">
        <tr>
          <th scope="col" className="py-2 font-normal">
            Brand
          </th>
          {trackedModels.map((model) => (
            <th key={model.id} scope="col" className="py-2 font-normal">
              <ModelChip model={model.id} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100">
        {brands.map((brand, index) => {
          const color = brandColors[index % brandColors.length];
          return (
            <tr key={brand.name}>
              <th scope="row" className="py-3 pr-4 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${color}`} />
                  {brand.name}
                </span>
              </th>
              {brand.perModel.map(({ model, named, answered }) => (
                <td key={model.id} className="py-3 pr-4">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <span className="h-2 w-24 rounded-full bg-neutral-100">
                      <span
                        className={`block h-2 rounded-full ${color}`}
                        style={{ width: width(named, answered) }}
                      />
                    </span>
                    {answered === 0
                      ? "No answers"
                      : `${percent(named, answered)} · ${named} of ${answered}`}
                  </span>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function AccuracyByModel({ accuracy: { perModel } }: { accuracy: Accuracy }) {
  return (
    <ul className="grid gap-4">
      {perModel.map(({ model, stated, confirmed, inconclusive, conflicting }) => (
        <li key={model.id} aria-label={model.name}>
          <p className="flex items-center justify-between">
            <ModelChip model={model.id} />
            <span className="font-semibold">{percent(confirmed, stated)}</span>
          </p>
          <span className="mt-2 flex h-2 overflow-hidden rounded-full bg-neutral-100">
            <span className="bg-emerald-500" style={{ width: width(confirmed, stated) }} />
            <span className="bg-amber-400" style={{ width: width(inconclusive, stated) }} />
            <span className="bg-red-500" style={{ width: width(conflicting, stated) }} />
          </span>
          <p className="mt-1 text-xs text-neutral-500">
            {confirmed} confirmed · {inconclusive} inconclusive · {conflicting} conflicting, of{" "}
            {stated} statements
          </p>
        </li>
      ))}
    </ul>
  );
}

function FixFirst({ loaded, claims }: { loaded: LoadedRun; claims: LoadedRun["judged"] }) {
  const state = claimsState(loaded);
  if (state) return state;
  if (claims.length === 0) {
    return <p className="text-neutral-500">No claim conflicts with the pages.</p>;
  }
  return <ClaimTable label="Fix first" claims={claims.slice(0, FIX_FIRST)} loaded={loaded} />;
}

function PromptTable({ prompts }: { prompts: PromptVisibility[] }) {
  return (
    <Table
      label="Visibility by prompt"
      columns={["Prompt", ...trackedModels.map((model) => model.name)]}
    >
      {prompts.map(({ prompt, perModel }) => (
        <tr key={prompt}>
          <Cell wide>{prompt}</Cell>
          {perModel.map(({ model, status, named, competitors }) => (
            <Cell key={model.id}>
              <NamedBadge status={status} named={named} />
              {competitors.length > 0 && (
                <p className="mt-2 text-xs text-neutral-500">{competitors.join(", ")}</p>
              )}
            </Cell>
          ))}
        </tr>
      ))}
    </Table>
  );
}
