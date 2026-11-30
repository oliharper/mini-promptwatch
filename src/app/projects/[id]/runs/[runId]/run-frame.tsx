import type { ReactNode } from "react";
import { PageHeader, Tabs, Time } from "#app/components.tsx";
import { Frame } from "#app/frame.tsx";
import type { LoadedRun } from "./load-run.ts";
import { RefreshEvery } from "./refresh-every.tsx";

type Tab = "overview" | "claims" | "answers" | "sources";

type RunFrameProps = {
  loaded: LoadedRun;
  tab?: Tab;
  crumbs?: { label: string; href?: string }[];
  title?: string;
  description: string;
  children: ReactNode;
};

export function RunFrame({
  loaded,
  tab,
  crumbs = [],
  title,
  description,
  children,
}: RunFrameProps) {
  const { project, run, runSources, judged, href } = loaded;
  const tabs = [
    { label: "Overview", href, active: tab === "overview" },
    { label: "Claims", count: judged.length, href: `${href}/claims`, active: tab === "claims" },
    {
      label: "Answers",
      count: run.answers.length,
      href: `${href}/answers`,
      active: tab === "answers",
    },
    {
      label: "Sources",
      count: runSources.length,
      href: `${href}/sources`,
      active: tab === "sources",
    },
  ];

  return (
    <Frame
      section="runs"
      project={project}
      crumbs={[
        { label: "Projects", href: "/" },
        { label: project.brandName, href: `/projects/${project.id}` },
        { label: "Runs", href: `/projects/${project.id}/runs` },
        { label: <Time date={run.createdAt} />, href: crumbs.length > 0 ? href : undefined },
        ...crumbs,
      ]}
      status={<RunStatus loaded={loaded} />}
    >
      <PageHeader title={title ?? "Run results"} description={description} />
      {tab && <Tabs label="Run" tabs={tabs} />}
      <div className="mt-6">{children}</div>
    </Frame>
  );
}

function RunStatus({ loaded }: { loaded: LoadedRun }) {
  const { run, runSources, isChecking } = loaded;
  const waiting = run.answers.filter((answer) => answer.status === "pending").length;
  const settled = runSources.filter(
    (source) => source.status !== "pending" && source.checkStatus !== "pending",
  ).length;
  const step =
    (waiting > 0 && `Answering · ${run.answers.length - waiting} of ${run.answers.length}`) ||
    (run.claimsStatus === "pending" && "Finding claims") ||
    (isChecking && `Checking pages · ${settled} of ${runSources.length}`);

  return (
    <p className="flex items-center gap-2 font-medium" role="status">
      {step || "Done"}
      <span
        className={`size-2 rounded-full ${step ? "animate-pulse bg-amber-400" : "bg-emerald-500"}`}
      />
      {step && <RefreshEvery seconds={1} />}
    </p>
  );
}
