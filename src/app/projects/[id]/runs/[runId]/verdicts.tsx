import type { ComponentProps } from "react";
import type { CountedClaim } from "#claims/claims.ts";
import { trackedModels } from "#runs/models.ts";
import type { Source } from "#sources/sources.ts";
import type { Flag, JudgedClaim, Outcome } from "#verdicts/verdicts.ts";
import { Badge, Cell, ModelChip, Table, TextLink } from "#app/components.tsx";
import { PlainText } from "./answers/answer-text.tsx";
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

function Statements({ claim }: { claim: JudgedClaim<CountedClaim> }) {
  return (
    <ul className="grid gap-2">
      {claim.statements.map((statement) => (
        <li key={statement.statementId} className="flex items-start gap-2">
          <ModelChip model={statement.trackedModel} />
          <span>
            <q className="text-neutral-700 italic">
              <PlainText text={statement.quote} />
            </q>
            <span className="block text-xs text-neutral-500">{statement.promptText}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function siteName(address: string) {
  return new URL(address).hostname.replace(/^www\./, "");
}

export function pageName({ address, onBrandSite }: Source) {
  const path = new URL(address).pathname.replace(/\/$/, "");
  return onBrandSite ? `${siteName(address)}${path}` : siteName(address);
}

export function PageTag({ source }: { source: Source }) {
  return (
    <span className="rounded-md bg-neutral-100 px-2 py-1 text-xs whitespace-nowrap text-neutral-700">
      {pageName(source)}
    </span>
  );
}

export function NeedsUpdate({ flags, loaded }: { flags: Flag<CountedClaim>[]; loaded: LoadedRun }) {
  return (
    <div className="grid gap-3">
      {flags.map(({ pages, claims: [example, ...more] }) => (
        <article
          key={pages.map((page) => page.id).join()}
          aria-label={example.claim.text}
          className="rounded-lg border border-neutral-200"
        >
          <div className="flex items-baseline justify-between gap-4 px-4 pt-3">
            <TextLink href={`${loaded.href}/claims/${example.claim.id}`}>
              {example.claim.text}
            </TextLink>
            {more.length > 0 && (
              <details className="shrink-0 text-right">
                <summary className="cursor-pointer text-blue-700">
                  +{more.length} more {more.length === 1 ? "claim" : "claims"}
                </summary>
                <ul className="mt-1 grid gap-1">
                  {more.map(({ claim }) => (
                    <li key={claim.id}>
                      <TextLink href={`${loaded.href}/claims/${claim.id}`}>{claim.text}</TextLink>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <div className="mt-3 grid divide-neutral-200 border-t border-neutral-100 lg:grid-cols-2 lg:divide-x">
            <Side says="yes" quotes={example.supporting} />
            <Side says="no" quotes={example.contradicting} />
          </div>
        </article>
      ))}
    </div>
  );
}

type SideProps = { says: "yes" | "no"; quotes: Flag<CountedClaim>["claims"][number]["supporting"] };

function Side({ says, quotes }: SideProps) {
  const pages = [...new Map(quotes.map(({ source }) => [source.id, source])).values()];

  return (
    <section aria-label={`Says ${says}`} className="p-4">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={says === "yes" ? "green" : "red"}>Says {says}</Badge>
        <PageTag source={pages[0]} />
        {pages.length > 1 && (
          <span className="text-xs text-neutral-500">
            +{pages.length - 1} {pages.length === 2 ? "page" : "pages"}
          </span>
        )}
      </p>
      <p className="mt-2 text-neutral-700">“{quotes[0].quote}”</p>
    </section>
  );
}
