import { notFound } from "next/navigation";
import { getProject } from "#projects/projects.ts";
import { PageHeader, Panel, TextLink } from "#app/components.tsx";
import { Frame } from "#app/frame.tsx";
import { updateCompetitorsAction, updateOtherNamesAction } from "#app/projects/actions.ts";
import { InlineForm } from "#app/projects/[id]/inline-form.tsx";

export default async function SettingsPage({ params }: PageProps<"/projects/[id]/settings">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();

  return (
    <Frame
      section="settings"
      project={project}
      crumbs={[
        { label: "Projects", href: "/" },
        { label: project.brandName, href: `/projects/${id}` },
        { label: "Settings" },
      ]}
    >
      <PageHeader
        title="Settings"
        description={<TextLink href={project.websiteUrl}>{project.websiteUrl}</TextLink>}
      />
      <div className="mt-6 grid gap-4">
        <Panel
          title="Other names"
          note={`Other names the models may use for ${project.brandName}, separated by commas.`}
        >
          <InlineForm
            name="otherNames"
            label="Other names"
            submitLabel="Save"
            value={project.otherNames.join(", ")}
            action={updateOtherNamesAction.bind(null, id)}
          />
        </Panel>
        <Panel title="Competitors" note="Brands to compare with, separated by commas.">
          <InlineForm
            name="competitors"
            label="Competitors"
            submitLabel="Save"
            value={project.competitors.join(", ")}
            action={updateCompetitorsAction.bind(null, id)}
          />
        </Panel>
      </div>
    </Frame>
  );
}
