import { PageHeader, Panel } from "#app/components.tsx";
import { Frame } from "#app/frame.tsx";
import { ProjectForm } from "./project-form.tsx";

export default function NewProjectPage() {
  return (
    <Frame section="new" crumbs={[{ label: "Projects", href: "/" }, { label: "New project" }]}>
      <PageHeader
        title="New project"
        description="The brand to track, its website and the competitors to compare it with"
      />
      <div className="mt-6 max-w-xl">
        <Panel title="Brand">
          <ProjectForm />
        </Panel>
      </div>
    </Frame>
  );
}
