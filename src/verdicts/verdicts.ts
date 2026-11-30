import { and, asc, eq } from "drizzle-orm";
import { claims } from "#claims/schema.ts";
import { db } from "#db/client.ts";
import { type TrackedModel, trackedModels } from "#runs/models.ts";
import type { Source } from "#sources/sources.ts";
import { sources } from "#sources/schema.ts";
import { evidence } from "./schema.ts";

export async function getEvidence(runId: string) {
  return db
    .select({
      id: evidence.id,
      sourceId: evidence.sourceId,
      claimId: evidence.claimId,
      quote: evidence.quote,
      stance: evidence.stance,
    })
    .from(evidence)
    .innerJoin(sources, eq(sources.id, evidence.sourceId))
    .where(eq(sources.runId, runId))
    .orderBy(asc(evidence.id));
}

export type Evidence = Awaited<ReturnType<typeof getEvidence>>[number];

export async function getQuote(runId: string, evidenceId: string) {
  const [quote] = await db
    .select({
      quote: evidence.quote,
      stance: evidence.stance,
      claimId: claims.id,
      claim: claims.text,
      url: sources.url,
      finalUrl: sources.finalUrl,
      title: sources.title,
      published: sources.published,
      text: sources.text,
    })
    .from(evidence)
    .innerJoin(sources, eq(sources.id, evidence.sourceId))
    .innerJoin(claims, eq(claims.id, evidence.claimId))
    .where(and(eq(evidence.id, evidenceId), eq(sources.runId, runId)));
  return quote;
}

export type Label = "Supports" | "Contradicts" | "Mixed" | "Nothing relevant";

export function sourceLabel(stances: Evidence["stance"][]): Label {
  const supports = stances.includes("supports");
  const contradicts = stances.includes("contradicts");
  if (supports && contradicts) return "Mixed";
  if (supports) return "Supports";
  if (contradicts) return "Contradicts";
  return "Nothing relevant";
}

export type Outcome = "Confirmed" | "Conflicting" | "Inconclusive";

export function outcome(labels: { label: Label; onBrandSite: boolean }[]): Outcome {
  if (otherSitesDisagree(labels)) return "Inconclusive";
  const deciding = [decisive(labels, true), decisive(labels, false)].find(
    (found) => found.length > 0,
  );
  if (deciding?.includes("Contradicts")) return "Conflicting";
  if (deciding?.includes("Supports")) return "Confirmed";
  return "Inconclusive";
}

export function otherSitesDisagree(labels: { label: Label; onBrandSite: boolean }[]) {
  const otherSites = decisive(labels, false);
  return (
    decisive(labels, true).length === 0 &&
    otherSites.includes("Supports") &&
    otherSites.includes("Contradicts")
  );
}

function decisive(labels: { label: Label; onBrandSite: boolean }[], onBrandSite: boolean) {
  return labels
    .filter((source) => source.onBrandSite === onBrandSite)
    .map((source) => source.label)
    .filter((label) => label === "Supports" || label === "Contradicts");
}

export function judgeClaims<Claim extends { id: string }>(
  runClaims: Claim[],
  runSources: Source[],
  runEvidence: Evidence[],
) {
  const checked = runSources.filter((source) => source.checkStatus === "done");
  return runClaims.map((claim) => {
    const quotes = runEvidence.filter((quote) => quote.claimId === claim.id);
    const speaking = checked.flatMap((source) => {
      const own = quotes.filter((quote) => quote.sourceId === source.id);
      if (own.length === 0) return [];
      const label = sourceLabel(own.map((quote) => quote.stance));
      return [{ source, label, onBrandSite: source.onBrandSite, quotes: own }];
    });
    return {
      ...claim,
      outcome: outcome(speaking),
      brandSiteDecides: decisive(speaking, true).length > 0,
      otherSitesDisagree: otherSitesDisagree(speaking),
      sources: speaking,
      silentSources: checked.length - speaking.length,
    };
  });
}

export type JudgedClaim<Claim extends { id: string }> = ReturnType<
  typeof judgeClaims<Claim>
>[number];

export type SpeakingSource = JudgedClaim<{ id: string }>["sources"][number];

export function brandPagesDisagree(labels: { label: Label; onBrandSite: boolean }[]) {
  const onBrandSite = labels.filter((source) => source.onBrandSite).map((source) => source.label);
  return (
    onBrandSite.includes("Mixed") ||
    (onBrandSite.includes("Supports") && onBrandSite.includes("Contradicts"))
  );
}

export function needsUpdate<Claim extends { id: string }>(judged: JudgedClaim<Claim>[]) {
  const flagged = judged
    .filter((claim) => brandPagesDisagree(claim.sources))
    .map((claim) => {
      const quotes = claim.sources
        .filter(({ source }) => source.onBrandSite)
        .flatMap(({ source, quotes }) => quotes.map((quote) => ({ ...quote, source })))
        .filter((quote) => quote.stance !== "related");
      const supporting = quotes.filter((quote) => quote.stance === "supports");
      const contradicting = quotes.filter((quote) => quote.stance === "contradicts");
      const pages = [...new Map(quotes.map(({ source }) => [source.id, source])).values()];
      return { claim, supporting, contradicting, pages };
    });
  const byPages = Map.groupBy(flagged, ({ pages }) => pages.map((page) => page.id).join());
  return [...byPages.values()].map((group) => ({
    pages: group[0].pages,
    claims: group.map(({ claim, supporting, contradicting }) => ({
      claim,
      supporting,
      contradicting,
    })),
  }));
}

export type Flag<Claim extends { id: string }> = ReturnType<typeof needsUpdate<Claim>>[number];

type CountedOutcome = { outcome: Outcome; perModel: { model: TrackedModel; stated: number }[] };

export function accuracy(judged: CountedOutcome[]) {
  const tally = (statements: (claim: CountedOutcome) => number) => {
    const count = (claims: CountedOutcome[]) =>
      claims.reduce((sum, claim) => sum + statements(claim), 0);
    const withOutcome = (outcome: Outcome) => judged.filter((claim) => claim.outcome === outcome);
    return {
      stated: count(judged),
      confirmed: count(withOutcome("Confirmed")),
      conflicting: count(withOutcome("Conflicting")),
      inconclusive: count(withOutcome("Inconclusive")),
    };
  };
  return {
    perModel: trackedModels.map((model) => ({
      model,
      ...tally(
        (claim) => claim.perModel.find((stated) => stated.model.id === model.id)?.stated ?? 0,
      ),
    })),
    total: tally((claim) => claim.perModel.reduce((sum, { stated }) => sum + stated, 0)),
  };
}

export type Accuracy = ReturnType<typeof accuracy>;
