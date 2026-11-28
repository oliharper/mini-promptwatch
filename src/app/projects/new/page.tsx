import Link from "next/link";
import { ProjectForm } from "./project-form.tsx";
import { link } from "../../ui.ts";

export default function NewProjectPage() {
  return (
    <main>
      <Link href="/" className={link}>
        All projects
      </Link>
      <h1 className="mt-6 mb-4 text-3xl font-bold">New project</h1>
      <ProjectForm />
    </main>
  );
}
