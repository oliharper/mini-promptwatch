import { connection } from "next/server";
import { Suspense } from "react";
import { listProjects } from "#projects/projects.ts";
import { ButtonLink, Cell, PageHeader, Table, TextLink } from "./components.tsx";
import { Frame } from "./frame.tsx";

export default function Home() {
  return (
    <Frame section="projects" crumbs={[{ label: "Projects" }]}>
      <PageHeader
        title="Projects"
        description="Brands whose visibility and facts in AI answers are tracked"
        actions={<ButtonLink href="/projects/new">New project</ButtonLink>}
      />
      <div className="mt-6">
        <Suspense fallback={<p>Loading…</p>}>
          <ProjectList />
        </Suspense>
      </div>
    </Frame>
  );
}

async function ProjectList() {
  await connection();
  const projects = await listProjects();
  if (projects.length === 0) return <p className="text-neutral-500">No projects yet.</p>;

  return (
    <Table label="Projects" columns={["Brand", "Website", "Competitors"]}>
      {projects.map((project) => (
        <tr key={project.id}>
          <Cell>
            <TextLink href={`/projects/${project.id}`}>{project.brandName}</TextLink>
          </Cell>
          <Cell>{project.websiteUrl}</Cell>
          <Cell wide>{project.competitors.join(", ")}</Cell>
        </tr>
      ))}
    </Table>
  );
}
