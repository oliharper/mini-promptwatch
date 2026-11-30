import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { trackedModels } from "#runs/models.ts";

const buttonVariants = {
  primary: "border-blue-600 bg-blue-600 text-white hover:bg-blue-700",
  secondary: "border-neutral-200 bg-white hover:bg-neutral-50",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof buttonVariants };

export function Button({ variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`cursor-pointer rounded-md border px-3 py-2 font-medium disabled:opacity-50 ${buttonVariants[variant]}`}
    />
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: keyof typeof buttonVariants };

export function ButtonLink({ variant = "primary", ...props }: ButtonLinkProps) {
  return (
    <Link
      {...props}
      className={`rounded-md border px-3 py-2 font-medium whitespace-nowrap ${buttonVariants[variant]}`}
    />
  );
}

export function Input(props: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className="grow rounded-md border border-neutral-200 px-3 py-2 focus:border-blue-600 focus:outline-none"
    />
  );
}

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className="text-blue-700 hover:underline" />;
}

export function Time({ date }: { date: Date }) {
  const text = date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return <time dateTime={date.toISOString()}>{text} UTC</time>;
}

type PageHeaderProps = { title: ReactNode; description: ReactNode; actions?: ReactNode };

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-neutral-500">{description}</p>
      </div>
      {actions}
    </div>
  );
}

type Tab = { label: string; count?: number; href: string; active: boolean };

export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="mt-4 flex gap-1 border-b border-neutral-200">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 pb-2 ${tab.active ? "border-blue-600 font-medium text-blue-700" : "border-transparent text-neutral-500 hover:text-neutral-900"}`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-1 text-neutral-400">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Stats({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="mt-6 flex divide-x divide-neutral-200 rounded-lg border border-neutral-200"
    >
      {children}
    </section>
  );
}

const dots = {
  red: "bg-red-500",
  amber: "bg-amber-400",
  green: "bg-emerald-500",
};

type StatProps = {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  dot?: keyof typeof dots;
  href?: string;
  active?: boolean;
};

export function Stat({ label, value, note, dot, href, active }: StatProps) {
  const content = (
    <>
      <p className="flex items-center gap-2 text-neutral-500">
        {dot && <span className={`size-2 rounded-full ${dots[dot]}`} />}
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note && <p className="text-xs text-neutral-500">{note}</p>}
    </>
  );
  if (!href) return <div className="flex-1 px-4 py-3">{content}</div>;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex-1 border-b-2 px-4 py-3 ${active ? "border-blue-600 bg-blue-50" : "border-transparent hover:bg-neutral-50"}`}
    >
      {content}
    </Link>
  );
}

type PanelProps = { title: string; note?: ReactNode; actions?: ReactNode; children: ReactNode };

export function Panel({ title, note, actions, children }: PanelProps) {
  return (
    <section aria-label={title} className="min-w-0 rounded-lg border border-neutral-200 p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-medium">{title}</h2>
        {actions}
      </div>
      {note && <p className="mt-1 text-neutral-500">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200">
      <table aria-label={label} className="w-full">
        <thead className="bg-neutral-50 text-left text-neutral-500">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-2 font-normal whitespace-nowrap">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Cell({ children, wide }: { children?: ReactNode; wide?: boolean }) {
  return (
    <td className={`px-4 py-3 align-top ${wide ? "w-full" : "whitespace-nowrap"}`}>{children}</td>
  );
}

const tones = {
  red: "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-700",
  green: "bg-emerald-50 text-emerald-700",
  neutral: "bg-neutral-100 text-neutral-600",
};

export function Badge({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={`rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

type NamedBadgeProps = { status: "pending" | "done" | "failed"; named: boolean };

export function NamedBadge({ status, named }: NamedBadgeProps) {
  if (status === "pending") return <Badge tone="neutral">Waiting</Badge>;
  if (status === "failed") return <Badge tone="neutral">Failed</Badge>;
  return named ? <Badge tone="green">Named</Badge> : <Badge tone="neutral">Not named</Badge>;
}

const modelDots = ["bg-emerald-600", "bg-blue-600"];

export function ModelChip({ model }: { model: string }) {
  const index = trackedModels.findIndex((tracked) => tracked.id === model);
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs whitespace-nowrap">
      <span className={`size-2 rounded-full ${modelDots[index] ?? "bg-neutral-400"}`} />
      {trackedModels[index]?.name ?? model}
    </span>
  );
}
