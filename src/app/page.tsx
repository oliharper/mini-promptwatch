import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { countPings } from "../ping/ping.ts";
import { listProjects } from "../projects/projects.ts";
import { sendTestJob } from "./actions.ts";
import { button, link } from "./ui.ts";

export default function Home() {
  return (
    <main>
      <h1 className="mb-4 text-3xl font-bold">Mini Promptwatch</h1>
      <Link href="/projects/new" className={link}>
        New project
      </Link>
      <Suspense fallback={<p>Loading…</p>}>
        <ProjectList />
      </Suspense>

      <h2 className="mt-8 text-xl font-bold">Queue check</h2>
      <form action={sendTestJob}>
        <button type="submit" className={button}>
          Send test job
        </button>
      </form>
      <Suspense fallback={<p>Loading…</p>}>
        <PingCounts />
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
          <Link href={`/projects/${project.id}`} className={link}>
            {project.brandName}
          </Link>{" "}
          <span className="text-neutral-500">{project.websiteUrl}</span>
        </li>
      ))}
    </ul>
  );
}

async function PingCounts() {
  await connection();
  const { sent, processed } = await countPings();
  return (
    <dl>
      <dt>Sent</dt>
      <dd data-testid="sent">{sent}</dd>
      <dt>Processed</dt>
      <dd data-testid="processed">{processed}</dd>
    </dl>
  );
}
