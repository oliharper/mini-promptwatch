import type { ComponentProps } from "react";
import type { CountedClaim } from "#claims/claims.ts";
import { trackedModels } from "#runs/models.ts";
import type { Evidence, Flag, JudgedClaim, Outcome } from "#verdicts/verdicts.ts";
import { Badge, Cell, ModelChip, Table, TextLink } from "#app/components.tsx";
import type { LoadedRun } from "./load-run.ts";

const outcomeTones: Record<Outcome, ComponentProps<typeof Badge>["tone"]> = {
  Conflicting: "red",
  Inconclusive: "amber",
  Confirmed: "green",
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return <Badge tone={outcomeTones[outcome]}>{outcome}</Badge>;
}

export function claimsState(loaded: LoadedRun) {
  const { run, judged, project } = loaded;
  if (run.claimsStatus === "pending") {
    const read = run.answers.filter((answer) => answer.claimsStatus !== "pending").length;
    return (
      <p className="text-neutral-500">
        Finding claims about {project.brandName}… {read} of {run.answers.length} answers read.
      </p>
    );
  }
  if (run.claimsStatus === "failed") {
    return <p className="text-red-700">Grouping claims failed: {run.claimsError}</p>;
  }
  if (judged.length === 0) {
    return (
      <p className="text-neutral-500">The answers state no facts about {project.brandName}.</p>
    );
  }
}

type ClaimTableProps = {
  label: string;
  claims: JudgedClaim<CountedClaim>[];
  loaded: LoadedRun;
};

export function ClaimTable({ label, claims, loaded }: ClaimTableProps) {
  const brand = loaded.project.brandName;

  return (
    <Table
      label={label}
      columns={["Claim", "Status", ...trackedModels.map((model) => model.name), ""]}
    >
      {claims.map((claim) => (
        <tr key={claim.id}>
          <Cell wide>
            <details>
              <summary className="cursor-pointer">{claim.text}</summary>
              <div className="mt-2">
                <Statements claim={claim} />
              </div>
            </details>
            {claim.otherSitesDisagree && (
              <p className="mt-1 text-xs text-neutral-500">
                Other sites disagree about it, and {brand}&apos;s own pages say nothing.
              </p>
            )}
          </Cell>
          <Cell>
            {loaded.isChecking ? (
              <Badge tone="neutral">Checking…</Badge>
            ) : (
              <OutcomeBadge outcome={claim.outcome} />
            )}
          </Cell>
          {claim.perModel.map(({ model, stated, checked }) => (
            <Cell key={model.id}>
              <span className={stated === 0 ? "text-neutral-400" : ""}>
                {stated} of {checked}
              </span>
            </Cell>
          ))}
          <Cell>
            <TextLink href={`${loaded.href}/claims/${claim.id}`}>Details →</TextLink>
          </Cell>
        </tr>
      ))}
    </Table>
  );
}

export function Statements({ claim }: { claim: JudgedClaim<CountedClaim> }) {
  return (
    <ul className="grid gap-2">
      {claim.statements.map((statement) => (
        <li key={statement.statementId} className="flex items-start gap-2">
          <ModelChip model={statement.trackedModel} />
          <span>
            <q className="text-neutral-700 italic">{statement.quote}</q>
            <span className="block text-xs text-neutral-500">{statement.promptText}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

type QuoteProps = { quote: Evidence; quoteHref: string };

const stanceNames = { supports: "Supports", contradicts: "Contradicts", related: "Related" };

export function Quote({ quote, quoteHref }: QuoteProps) {
  return (
    <li className="border-l-2 border-neutral-200 pl-3">
      <p>
        <span className="text-neutral-500">{stanceNames[quote.stance]}:</span> <q>{quote.quote}</q>
      </p>
      <p className="mt-1 text-xs">
        <TextLink href={`${quoteHref}/${quote.id}`}>Check on the page</TextLink>
      </p>
    </li>
  );
}

export function NeedsUpdate({ flags, loaded }: { flags: Flag<CountedClaim>[]; loaded: LoadedRun }) {
  return (
    <ul className="grid gap-3">
      {flags.map(({ pages, claims }) => (
        <li key={pages.map((page) => page.id).join()} className="rounded-md bg-neutral-50 p-3">
          <p className="font-medium">
            {pages.length === 1 ? "A page disagrees with itself" : "Pages disagree"}:{" "}
            {pages.map((page) => page.title ?? page.address).join(" and ")}
          </p>
          <ul className="mt-2 grid gap-1">
            {claims.map(({ claim }) => (
              <li key={claim.id}>
                <TextLink href={`${loaded.href}/claims/${claim.id}`}>{claim.text}</TextLink>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
