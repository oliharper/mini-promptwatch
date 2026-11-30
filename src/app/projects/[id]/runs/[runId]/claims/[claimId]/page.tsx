import { notFound } from "next/navigation";
import { trackedModels } from "#runs/models.ts";
import type { Label, SpeakingSource } from "#verdicts/verdicts.ts";
import { Badge, Panel, TextLink } from "#app/components.tsx";
import { type LoadedRun, loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";
import { Mentions, OutcomeBadge, Quote } from "#app/projects/[id]/runs/[runId]/verdicts.tsx";

export default async function ClaimPage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/claims/[claimId]">) {
  const { id, runId, claimId } = await params;
  const loaded = await loadRun(id, runId);
  const claim = loaded.judged.find((judged) => judged.id === claimId);
  if (!claim) notFound();
  const brand = loaded.project.brandName;
  const settles = ({ label }: SpeakingSource) => label === "Supports" || label === "Contradicts";
  const settling = claim.sources.filter(settles);
  const unsettled = claim.sources.filter((speaking) => !settles(speaking));
  const onBrandSite = settling.filter(({ onBrandSite }) => onBrandSite);
  const onOtherSites = settling.filter(({ onBrandSite }) => !onBrandSite);

  return (
    <RunFrame
      loaded={loaded}
      crumbs={[{ label: "Claims", href: `${loaded.href}/claims` }, { label: "Claim details" }]}
      title="Claim details"
      description="Where the answers say it, and what each page says about it"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Claim" className="rounded-lg border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Claim</p>
          <h2 className="mt-1 text-base font-medium">{claim.text}</h2>
          <p className="mt-2 text-neutral-500">
            Stated in{" "}
            {claim.perModel
              .map(
                ({ stated, checked }, index) =>
                  `${stated} of ${checked} ${trackedModels[index].name} answers`,
              )
              .join(" · ")}
          </p>
        </section>
        <Verdict loaded={loaded} claim={claim} />
      </div>

      <div className="mt-6 grid gap-6">
        <SourceCards
          title={`What ${brand}'s site says`}
          empty={`No page on ${brand}'s site settles it.`}
          sources={onBrandSite}
          loaded={loaded}
        />
        <SourceCards
          title="What other sites say"
          empty="No other site settles it."
          sources={onOtherSites}
          loaded={loaded}
        />
        {(unsettled.length > 0 || claim.silentSources > 0) && (
          <details>
            <summary className="cursor-pointer text-neutral-500">
              {unsettled.length} {unsettled.length === 1 ? "page is" : "pages are"} about it without
              settling it · {claim.silentSources}{" "}
              {claim.silentSources === 1 ? "page says" : "pages say"} nothing about it
            </summary>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              {unsettled.map((speaking) => (
                <SourceCard key={speaking.source.id} speaking={speaking} loaded={loaded} />
              ))}
            </div>
          </details>
        )}
        <Panel title="What the answers say">
          <Mentions claim={claim} />
        </Panel>
      </div>
    </RunFrame>
  );
}

type JudgedClaim = LoadedRun["judged"][number];

function Verdict({ loaded, claim }: { loaded: LoadedRun; claim: JudgedClaim }) {
  const brand = loaded.project.brandName;
  const says = (verb: string) =>
    claim.brandSiteDecides
      ? `${brand}'s site ${verb}s this`
      : `Other sites ${verb} this, and ${brand}'s site says nothing`;
  const verdicts = {
    Conflicting: says("contradict"),
    Confirmed: says("confirm"),
    Inconclusive: claim.otherSitesDisagree
      ? `Other sites disagree about this, and ${brand}'s site says nothing`
      : "No page settles this",
  };

  return (
    <section aria-label="Verdict" className="rounded-lg border border-neutral-200 p-4">
      {loaded.isChecking ? (
        <p className="text-neutral-500">Checking the pages…</p>
      ) : (
        <>
          <OutcomeBadge outcome={claim.outcome} />
          <p className="mt-2 text-base font-medium">{verdicts[claim.outcome]}.</p>
        </>
      )}
    </section>
  );
}

const labelTones: Record<Label, "green" | "red" | "amber" | "neutral"> = {
  Supports: "green",
  Contradicts: "red",
  Mixed: "amber",
  "Nothing relevant": "neutral",
};

type SourceCardsProps = {
  title: string;
  empty: string;
  sources: SpeakingSource[];
  loaded: LoadedRun;
};

function SourceCards({ title, empty, sources, loaded }: SourceCardsProps) {
  return (
    <section aria-label={title}>
      <h2 className="font-medium">{title}</h2>
      {sources.length === 0 ? (
        <p className="mt-2 text-neutral-500">{empty}</p>
      ) : (
        <div className="mt-2 grid gap-4 lg:grid-cols-2">
          {sources.map((speaking) => (
            <SourceCard key={speaking.source.id} speaking={speaking} loaded={loaded} />
          ))}
        </div>
      )}
    </section>
  );
}

function SourceCard({ speaking, loaded }: { speaking: SpeakingSource; loaded: LoadedRun }) {
  const { source, label, quotes } = speaking;

  return (
    <article
      aria-label={source.title ?? source.address}
      className="rounded-lg border border-neutral-200 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{source.title ?? source.address}</p>
          <p className="truncate text-xs text-neutral-500">
            <TextLink href={source.address}>{source.address}</TextLink> ·{" "}
            {source.published ?? "no date"}
          </p>
        </div>
        <Badge tone={labelTones[label]}>{label}</Badge>
      </div>
      <ul className="mt-3 grid gap-3">
        {quotes.map((quote) => (
          <Quote key={quote.id} quote={quote} quoteHref={`${loaded.href}/quotes`} />
        ))}
      </ul>
    </article>
  );
}
