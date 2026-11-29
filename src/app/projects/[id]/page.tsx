import { notFound } from "next/navigation";
import { getProject, listPrompts } from "../../../projects/projects.ts";
import { trackedModels } from "../../../runs/models.ts";
import { listRuns } from "../../../runs/runs.ts";
import { Button, TextLink, Time } from "../../components.tsx";
import {
  addPromptAction,
  deletePromptAction,
  startRunAction,
  updateCompetitorsAction,
  updateOtherNamesAction,
  updatePromptAction,
} from "../actions.ts";
import { InlineForm } from "./inline-form.tsx";

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const prompts = await listPrompts(id);
  const runs = await listRuns(id);

  return (
    <main>
      <TextLink href="/">All projects</TextLink>
      <h1 className="mt-6 text-3xl font-bold">{project.brandName}</h1>
      <TextLink href={project.websiteUrl}>{project.websiteUrl}</TextLink>

      <h2 className="mt-8 text-xl font-bold">Other names</h2>
      <p className="mb-4 text-neutral-500">
        Other names the models may use for {project.brandName}, separated by commas.
      </p>
      <InlineForm
        name="otherNames"
        label="Other names"
        submitLabel="Save"
        value={project.otherNames.join(", ")}
        action={updateOtherNamesAction.bind(null, id)}
      />

      <h2 className="mt-8 text-xl font-bold">Competitors</h2>
      <p className="mb-4 text-neutral-500">Brands to compare with, separated by commas.</p>
      <InlineForm
        name="competitors"
        label="Competitors"
        submitLabel="Save"
        value={project.competitors.join(", ")}
        action={updateCompetitorsAction.bind(null, id)}
      />

      <h2 className="mt-8 text-xl font-bold">Prompts</h2>
      <p className="mb-4 text-neutral-500">Questions a buyer would ask an AI model.</p>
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

      <h2 className="mt-8 text-xl font-bold">Runs</h2>
      <p className="mb-4 text-neutral-500">
        A run asks every question to {trackedModels.map((model) => model.name).join(" and ")}.
      </p>
      <form action={startRunAction.bind(null, id)}>
        <Button type="submit" disabled={prompts.length === 0}>
          Run prompts
        </Button>
      </form>
      <ul className="my-4 grid gap-1">
        {runs.map((run) => (
          <li key={run.id}>
            <TextLink href={`/projects/${id}/runs/${run.id}`}>
              <Time date={run.createdAt} />
            </TextLink>{" "}
            <span className="text-neutral-500">
              {run.done} done, {run.failed} failed, {run.pending} waiting
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
