import { notFound } from "next/navigation";
import { getProject, listPrompts } from "#projects/projects.ts";
import { trackedModels } from "#runs/models.ts";
import { Button, PageHeader, Panel } from "#app/components.tsx";
import { Frame } from "#app/frame.tsx";
import {
  addPromptAction,
  deletePromptAction,
  startRunAction,
  updatePromptAction,
} from "#app/projects/actions.ts";
import { InlineForm } from "./inline-form.tsx";

export default async function PromptsPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const prompts = await listPrompts(id);

  return (
    <Frame
      section="prompts"
      project={project}
      crumbs={[
        { label: "Projects", href: "/" },
        { label: project.brandName },
        { label: "Prompts" },
      ]}
    >
      <PageHeader
        title={project.brandName}
        description={`Questions a buyer would ask an AI model. A run asks every question to ${trackedModels.map((model) => model.name).join(" and ")}.`}
        actions={
          <form action={startRunAction.bind(null, id)}>
            <Button type="submit" disabled={prompts.length === 0}>
              Run prompts
            </Button>
          </form>
        }
      />
      <div className="mt-6">
        <Panel title={`Prompts · ${prompts.length}`}>
          <ol className="mb-4 grid gap-2">
            {prompts.map((prompt) => (
              <li key={prompt.id}>
                <InlineForm
                  name="text"
                  label="Question"
                  submitLabel="Save"
                  value={prompt.text}
                  action={updatePromptAction.bind(null, prompt.id)}
                  deleteAction={deletePromptAction.bind(null, prompt.id)}
                />
              </li>
            ))}
          </ol>
          <InlineForm
            name="text"
            label="New question"
            submitLabel="Add"
            action={addPromptAction.bind(null, id)}
          />
        </Panel>
      </div>
    </Frame>
  );
}
