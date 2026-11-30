import { notFound } from "next/navigation";
import { getProject } from "#projects/projects.ts";
import { listRuns } from "#runs/runs.ts";
import { Cell, PageHeader, Table, TextLink, Time } from "#app/components.tsx";
import { Frame } from "#app/frame.tsx";

export default async function RunsPage({ params }: PageProps<"/projects/[id]/runs">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const runs = await listRuns(id);

  return (
    <Frame
      section="runs"
      project={project}
      crumbs={[
        { label: "Projects", href: "/" },
        { label: project.brandName, href: `/projects/${id}` },
        { label: "Runs" },
      ]}
    >
      <PageHeader
        title="Runs"
        description={`Each run asks every prompt to every model and checks what the answers say about ${project.brandName}.`}
      />
      <div className="mt-6">
        {runs.length === 0 ? (
          <p className="text-neutral-500">No runs yet. Start one from the prompts.</p>
        ) : (
          <Table label="Runs" columns={["Run", "Answers done", "Failed", "Waiting"]}>
            {runs.map((run) => (
              <tr key={run.id}>
                <Cell wide>
                  <TextLink href={`/projects/${id}/runs/${run.id}`}>
                    <Time date={run.createdAt} />
                  </TextLink>
                </Cell>
                <Cell>{run.done}</Cell>
                <Cell>{run.failed}</Cell>
                <Cell>{run.pending}</Cell>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </Frame>
  );
}
