import * as stylex from "@stylexjs/stylex";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProject, listPrompts } from "../../../projects/projects.ts";
import { ui } from "../../ui.ts";
import { addPromptAction, deletePromptAction, updatePromptAction } from "../actions.ts";
import { PromptForm } from "./prompt-form.tsx";

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const prompts = await listPrompts(id);

  return (
    <main>
      <Link href="/">All projects</Link>
      <h1 {...stylex.props(styles.title)}>{project.brandName}</h1>
      <a href={project.websiteUrl}>{project.websiteUrl}</a>

      <h2>Prompts</h2>
      <p {...stylex.props(ui.muted)}>Questions a buyer would ask an AI model.</p>
      <ol {...stylex.props(styles.list)}>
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

const styles = stylex.create({
  title: {
    marginBottom: 0,
  },
  list: {
    display: "grid",
    gap: 8,
    paddingInlineStart: 0,
    listStyle: "none",
  },
});
