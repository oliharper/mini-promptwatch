import Link from "next/link";
import { notFound } from "next/navigation";
import type { Label, Outcome, SpeakingSource } from "#verdicts/verdicts.ts";
import { Badge, ModelChip, TextLink } from "#app/components.tsx";
import { type LoadedRun, loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { PlainText } from "#app/projects/[id]/runs/[runId]/answers/answer-text.tsx";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";
import { OutcomeBadge, pageName, PageTag } from "#app/projects/[id]/runs/[runId]/verdicts.tsx";

type JudgedClaim = LoadedRun["judged"][number];

export default async function ClaimPage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/claims/[claimId]">) {
  const { id, runId, claimId } = await params;
  const loaded = await loadRun(id, runId);
  const claim = loaded.judged.find((judged) => judged.id === claimId);
  if (!claim) notFound();
  const stated = claim.perModel.reduce((sum, { stated }) => sum + stated, 0);
  const checked = claim.sources.length + claim.silentSources;

  return (
    <RunFrame
      loaded={loaded}
      crumbs={[{ label: "Claims", href: `${loaded.href}/claims` }, { label: "Claim" }]}
      title={claim.text}
      description={`Said in ${stated} of ${loaded.run.answers.length} answers · checked against ${checked} pages`}
    >
      <Comparison loaded={loaded} claim={claim} />
      <Evidence loaded={loaded} claim={claim} />
    </RunFrame>
  );
}

const verdictTones: Record<Outcome | "Checking", { frame: string; header: string }> = {
  Conflicting: { frame: "border-red-200", header: "bg-red-50 text-red-800" },
  Inconclusive: { frame: "border-amber-200", header: "bg-amber-50 text-amber-800" },
  Confirmed: { frame: "border-emerald-200", header: "bg-emerald-50 text-emerald-800" },
  Checking: { frame: "border-neutral-200", header: "bg-neutral-50 text-neutral-600" },
};

function Comparison({ loaded, claim }: { loaded: LoadedRun; claim: JudgedClaim }) {
  const brand = loaded.project.brandName;
  const [first, ...more] = claim.statements;
  const deciding = decidingQuote(claim);
  const tone = verdictTones[loaded.isChecking ? "Checking" : claim.outcome];

  return (
    <section aria-label="Verdict" className={`overflow-hidden rounded-lg border ${tone.frame}`}>
      <header className={`flex items-center gap-3 px-4 py-3 ${tone.header}`}>
        {loaded.isChecking ? (
          <p className="font-medium">Checking the pages…</p>
        ) : (
          <>
            <OutcomeBadge outcome={claim.outcome} />
            <p className="text-base font-medium">{verdict(claim, brand)}.</p>
          </>
        )}
      </header>
      <div className="grid divide-neutral-200 lg:grid-cols-2 lg:divide-x">
        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 uppercase">What the AI said</p>
          {first && (
            <>
              <p className="mt-3 text-lg">
                “<PlainText text={first.quote} />”
              </p>
              <p className="mt-3 flex items-center gap-2 text-neutral-500">
                <ModelChip model={first.trackedModel} /> asked “{first.promptText}”
              </p>
            </>
          )}
          {more.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-blue-700">
                {more.length} more {more.length === 1 ? "answer" : "answers"}
              </summary>
              <ul className="mt-2 grid gap-2">
                {more.map((statement) => (
                  <li key={statement.statementId} className="flex items-start gap-2">
                    <ModelChip model={statement.trackedModel} />
                    <q>
                      <PlainText text={statement.quote} />
                    </q>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 uppercase">
            {deciding && !deciding.speaking.onBrandSite
              ? "What other sites say"
              : `What ${brand}'s site says`}
          </p>
          {deciding ? (
            <>
              <p className="mt-3 text-lg">“{deciding.quote.quote}”</p>
              <p className="mt-3 flex items-center gap-2 text-neutral-500">
                <PageTag source={deciding.speaking.source} />
                <TextLink href={`${loaded.href}/quotes/${deciding.quote.id}`}>
                  See it on the page →
                </TextLink>
              </p>
            </>
          ) : (
            <p className="mt-3 text-lg text-neutral-500">Nothing that settles it.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function verdict(claim: JudgedClaim, brand: string) {
  const says = (verb: string) =>
    claim.brandSiteDecides
      ? `${brand}'s site ${verb}s this`
      : `Other sites ${verb} this, and ${brand}'s site says nothing`;
  if (claim.outcome === "Conflicting") return says("contradict");
  if (claim.outcome === "Confirmed") return says("confirm");
  return claim.otherSitesDisagree
    ? `Other sites disagree about this, and ${brand}'s site says nothing`
    : "No page settles this";
}

function decidingQuote(claim: JudgedClaim) {
  if (claim.outcome === "Inconclusive") return undefined;
  const label: Label = claim.outcome === "Conflicting" ? "Contradicts" : "Supports";
  const speaking = claim.sources.find(
    (source) => source.label === label && source.onBrandSite === claim.brandSiteDecides,
  );
  return speaking && { speaking, quote: shownQuote(speaking) };
}

function shownQuote({ quotes }: SpeakingSource) {
  return quotes.find((quote) => quote.stance !== "related") ?? quotes[0];
}

function settles({ label }: SpeakingSource) {
  return label === "Supports" || label === "Contradicts";
}

function Evidence({ loaded, claim }: { loaded: LoadedRun; claim: JudgedClaim }) {
  const unsettled = claim.sources.filter((speaking) => !settles(speaking));

  return (
    <section aria-label="All evidence" className="mt-8">
      <h2 className="font-medium">All evidence</h2>
      <div className="mt-3 overflow-hidden rounded-lg border border-neutral-200">
        <SourceGroup
          title={`${loaded.project.brandName}'s site`}
          sources={claim.sources.filter((speaking) => speaking.onBrandSite && settles(speaking))}
          loaded={loaded}
        />
        <SourceGroup
          title="Other sites"
          sources={claim.sources.filter((speaking) => !speaking.onBrandSite && settles(speaking))}
          loaded={loaded}
        />
        {(unsettled.length > 0 || claim.silentSources > 0) && (
          <details className="border-t border-neutral-200">
            <summary className="cursor-pointer px-4 py-2 text-neutral-500">
              {unsettled.length} more {unsettled.length === 1 ? "page mentions" : "pages mention"}{" "}
              it without settling it · {claim.silentSources} say nothing
            </summary>
            <SourceRows sources={unsettled} loaded={loaded} />
          </details>
        )}
      </div>
    </section>
  );
}

type SourceGroupProps = { title: string; sources: SpeakingSource[]; loaded: LoadedRun };

function SourceGroup({ title, sources, loaded }: SourceGroupProps) {
  const supports = sources.filter(({ label }) => label === "Supports").length;
  const contradicts = sources.filter(({ label }) => label === "Contradicts").length;

  return (
    <section aria-label={title} className="border-t border-neutral-200 first:border-t-0">
      <p className="bg-neutral-50 px-4 py-2 text-neutral-500">
        {title} ·{" "}
        {sources.length === 0 ? (
          "nothing that settles it"
        ) : (
          <>
            {contradicts > 0 && <span className="text-red-700">{contradicts} contradict</span>}
            {contradicts > 0 && supports > 0 && " · "}
            {supports > 0 && <span className="text-emerald-700">{supports} support</span>}
          </>
        )}
      </p>
      <SourceRows sources={sources} loaded={loaded} />
    </section>
  );
}

const labelTones: Record<Label, "green" | "red" | "amber" | "neutral"> = {
  Supports: "green",
  Contradicts: "red",
  Mixed: "amber",
  "Nothing relevant": "neutral",
};

function SourceRows({ sources, loaded }: { sources: SpeakingSource[]; loaded: LoadedRun }) {
  return (
    <ul className="divide-y divide-neutral-100">
      {sources.map((speaking) => {
        const quote = shownQuote(speaking);
        return (
          <li key={speaking.source.id}>
            <Link
              href={`${loaded.href}/quotes/${quote.id}`}
              className="flex items-center gap-4 px-4 py-3 hover:bg-neutral-50"
            >
              <span className="w-28 shrink-0">
                <Badge tone={labelTones[speaking.label]}>{speaking.label}</Badge>
              </span>
              <span className="w-56 shrink-0 truncate text-neutral-700">
                {pageName(speaking.source)}
              </span>
              <span className="min-w-0 grow truncate text-neutral-600">
                “{quote.quote}”
                {speaking.quotes.length > 1 && (
                  <span className="text-neutral-400"> +{speaking.quotes.length - 1}</span>
                )}
              </span>
              <span className="text-blue-700">→</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
