import { getCosts } from "#costs/costs.ts";
import type { Source } from "#sources/sources.ts";
import { Badge, Cell, Panel, Table, TextLink } from "#app/components.tsx";
import { CostTable } from "#app/projects/[id]/runs/[runId]/costs.tsx";
import { type LoadedRun, loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";

export default async function SourcesPage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/sources">) {
  const { id, runId } = await params;
  const loaded = await loadRun(id, runId);
  const brand = loaded.project.brandName;
  const costs = await getCosts(runId);

  return (
    <RunFrame
      loaded={loaded}
      tab="sources"
      description={`Pages the claims are checked against: pages on ${brand}'s site chosen for the claims, and the pages the answers cite. And what the run cost.`}
    >
      <div className="grid gap-4">
        <Pages loaded={loaded} />
        <Panel
          title="Cost"
          note="What the model calls of this run cost, as billed by Vercel AI Gateway or priced from Anthropic's token prices. Calls that failed are not counted."
        >
          <CostTable costs={costs} />
        </Panel>
      </div>
    </RunFrame>
  );
}

function Pages({ loaded }: { loaded: LoadedRun }) {
  const { run, runSources, project } = loaded;
  if (run.claimsStatus === "pending") {
    return <p className="text-neutral-500">Pages are chosen once the claims are found.</p>;
  }
  if (run.claimsStatus === "failed") {
    return <p className="text-neutral-500">No claims, so no pages were chosen.</p>;
  }
  if (run.sourcesStatus === "pending") {
    return <p className="text-neutral-500">Choosing pages on {project.brandName}&apos;s site…</p>;
  }
  if (run.sourcesStatus === "failed") {
    return <p className="text-red-700">Choosing pages failed: {run.sourcesError}</p>;
  }

  return (
    <>
      <SourceList
        title={`On ${project.brandName}'s site`}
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
    <Panel title={`${title}: ${read} of ${sources.length} read`}>
      <Table label={title} columns={["Page", "Date", "State"]}>
        {sources.map((source) => (
          <tr key={source.id}>
            <Cell wide>
              <p>{source.title ?? source.address}</p>
              <p className="text-xs break-all">
                <TextLink href={source.address}>{source.address}</TextLink>
              </p>
            </Cell>
            <Cell>{source.published ?? <span className="text-neutral-400">No date</span>}</Cell>
            <Cell>
              <SourceState source={source} />
            </Cell>
          </tr>
        ))}
      </Table>
    </Panel>
  );
}

function SourceState({ source }: { source: Source }) {
  if (source.status === "pending") return <Badge tone="neutral">Reading…</Badge>;
  if (source.status === "failed") return <Badge tone="red">Not read: {source.error}</Badge>;
  if (source.checkStatus === "pending") return <Badge tone="neutral">Checking…</Badge>;
  if (source.checkStatus === "failed") {
    return <Badge tone="red">Not checked: {source.checkError}</Badge>;
  }
  if (source.checkStatus === "skipped") {
    return <Badge tone="neutral">Not checked: does not name the brand</Badge>;
  }
  return <Badge tone="green">Checked</Badge>;
}
