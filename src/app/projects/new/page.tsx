import Link from "next/link";
import { ProjectForm } from "./project-form.tsx";

export default function NewProjectPage() {
  return (
    <main>
      <Link href="/">All projects</Link>
      <h1>New project</h1>
      <ProjectForm />
    </main>
  );
}
