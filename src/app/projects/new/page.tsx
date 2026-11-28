import { TextLink } from "../../components.tsx";
import { ProjectForm } from "./project-form.tsx";

export default function NewProjectPage() {
  return (
    <main>
      <TextLink href="/">All projects</TextLink>
      <h1 className="mt-6 mb-4 text-3xl font-bold">New project</h1>
      <ProjectForm />
    </main>
  );
}
