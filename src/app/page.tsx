import * as stylex from "@stylexjs/stylex";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { countPings } from "../ping/ping.ts";
import { listProjects } from "../projects/projects.ts";
import { sendTestJob } from "./actions.ts";
import { ui } from "./ui.ts";

export default function Home() {
  return (
    <main>
      <h1>Mini Promptwatch</h1>
      <Link href="/projects/new">New project</Link>
      <Suspense fallback={<p>Loading…</p>}>
        <ProjectList />
      </Suspense>

      <h2>Queue check</h2>
      <form action={sendTestJob}>
        <button type="submit">Send test job</button>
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
    <ul>
      {projects.map((project) => (
        <li key={project.id}>
          <Link href={`/projects/${project.id}`}>{project.brandName}</Link>{" "}
          <span {...stylex.props(ui.muted)}>{project.websiteUrl}</span>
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
