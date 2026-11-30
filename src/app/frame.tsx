import Link from "next/link";
import type { ReactNode } from "react";

type Section = "projects" | "new" | "prompts" | "runs" | "settings";
type Crumb = { label: ReactNode; href?: string };

type FrameProps = {
  section: Section;
  project?: { id: string; brandName: string };
  crumbs: Crumb[];
  status?: ReactNode;
  children: ReactNode;
};

export function Frame({ section, project, crumbs, status, children }: FrameProps) {
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-neutral-200 bg-neutral-50 p-3">
        <Link href="/" className="flex items-center gap-2 px-2 py-2 font-semibold">
          <span className="grid size-6 place-items-center rounded-md bg-blue-600 text-xs text-white">
            M
          </span>
          Mini Promptwatch
        </Link>
        <nav aria-label="Main" className="mt-4 grid gap-1">
          <NavLink href="/" active={section === "projects"}>
            All projects
          </NavLink>
          <NavLink href="/projects/new" active={section === "new"}>
            New project
          </NavLink>
          {project && (
            <>
              <p className="mt-4 truncate px-2 text-xs text-neutral-400">{project.brandName}</p>
              <NavLink href={`/projects/${project.id}`} active={section === "prompts"}>
                Prompts
              </NavLink>
              <NavLink href={`/projects/${project.id}/runs`} active={section === "runs"}>
                Runs
              </NavLink>
              <NavLink href={`/projects/${project.id}/settings`} active={section === "settings"}>
                Settings
              </NavLink>
            </>
          )}
        </nav>
      </aside>
      <div className="min-w-0 grow">
        <header className="flex items-center justify-between gap-4 border-b border-neutral-200 px-6 py-3">
          <nav aria-label="Breadcrumbs" className="flex items-center gap-2 text-neutral-500">
            {crumbs.map((crumb, index) => (
              <span key={index} className="flex items-center gap-2">
                {index > 0 && <span className="text-neutral-300">›</span>}
                {crumb.href ? (
                  <Link href={crumb.href} className="hover:text-neutral-900">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-neutral-900">{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
          {status}
        </header>
        <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
      </div>
    </div>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-2 py-2 ${active ? "bg-neutral-200 font-medium text-neutral-900" : "text-neutral-600 hover:bg-neutral-100"}`}
    >
      {children}
    </Link>
  );
}
