import { connection } from "next/server";
import { Suspense } from "react";
import { listProjects } from "../projects/projects.ts";
import { TextLink } from "./components.tsx";

export default function Home() {
  return (
    <main>
      <h1 className="mb-4 text-3xl font-bold">Mini Promptwatch</h1>
      <TextLink href="/projects/new">New project</TextLink>
      <Suspense fallback={<p>Loading…</p>}>
        <ProjectList />
      </Suspense>
    </main>
  );
}

async function ProjectList() {
  await connection();
  const projects = await listProjects();
  if (projects.length === 0) return <p>No projects yet.</p>;

  return (
    <ul className="my-4 grid gap-1">
      {projects.map((project) => (
        <li key={project.id}>
          <TextLink href={`/projects/${project.id}`}>{project.brandName}</TextLink>{" "}
          <span className="text-neutral-500">{project.websiteUrl}</span>
        </li>
      ))}
    </ul>
  );
}
