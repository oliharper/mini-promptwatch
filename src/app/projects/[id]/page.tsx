import Link from "next/link";
import { notFound } from "next/navigation";
import { getProject, listPrompts } from "../../../projects/projects.ts";
import { addPromptAction, deletePromptAction, updatePromptAction } from "../actions.ts";
import { PromptForm } from "./prompt-form.tsx";
import { link } from "../../ui.ts";

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const prompts = await listPrompts(id);

  return (
    <main>
      <Link href="/" className={link}>
        All projects
      </Link>
      <h1 className="mt-6 text-3xl font-bold">{project.brandName}</h1>
      <a href={project.websiteUrl} className={link}>
        {project.websiteUrl}
      </a>

      <h2 className="mt-8 text-xl font-bold">Prompts</h2>
      <p className="mb-4 text-neutral-500">Questions a buyer would ask an AI model.</p>
      <ol className="mb-4 grid gap-2">
        {prompts.map((prompt) => (
          <li key={prompt.id}>
            <PromptForm
              label="Question"
              submitLabel="Save"
              text={prompt.text}
              action={updatePromptAction.bind(null, prompt.id)}
              deleteAction={deletePromptAction.bind(null, prompt.id)}
            />
          </li>
        ))}
      </ol>
      <PromptForm label="New question" submitLabel="Add" action={addPromptAction.bind(null, id)} />
    </main>
  );
}
