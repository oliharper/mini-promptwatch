import { and, asc, eq, sql } from "drizzle-orm";
import { fromDrizzle } from "pg-boss";
import { claims } from "#claims/schema.ts";
import { recordCost } from "#costs/costs.ts";
import { db, type Transaction } from "#db/client.ts";
import { projects } from "#projects/schema.ts";
import { type DeadJob, getSender, isPermanent, lastError, type QueuedJob } from "#queue.ts";
import { trackedModels } from "#runs/models.ts";
import { runs } from "#runs/schema.ts";
import type { Source } from "#sources/sources.ts";
import { sources } from "#sources/schema.ts";
import type { Checked, Judge } from "./models.ts";
import { evidence } from "./schema.ts";

export const CHECK_QUEUE = "check-source";
export const FAILED_CHECK_QUEUE = "check-source-failed";

export type CheckJob = { sourceId: string };

export async function queueCheck(tx: Transaction, sourceId: string) {
  const boss = await getSender();
  await boss.send(CHECK_QUEUE, { sourceId } satisfies CheckJob, { db: fromDrizzle(tx, sql) });
}

export async function processCheckJob(job: QueuedJob<CheckJob>, judge: Judge) {
  try {
    await checkSource(job.data.sourceId, judge, job.signal);
  } catch (error) {
    if (!isPermanent(error)) throw error;
    await failCheck(job.data.sourceId, error.message);
  }
}

export async function processFailedCheckJob(job: DeadJob<CheckJob>) {
  await failCheck(job.data.sourceId, lastError(job));
}

async function failCheck(sourceId: string, error: string | undefined) {
  await db
    .update(sources)
    .set({ checkStatus: "failed", checkError: error })
    .where(and(eq(sources.id, sourceId), eq(sources.checkStatus, "pending")));
}

async function checkSource(sourceId: string, judge: Judge, abortSignal: AbortSignal) {
  const [source] = await db
    .select({
      runId: sources.runId,
      url: sources.url,
      title: sources.title,
      text: sources.text,
      checkStatus: sources.checkStatus,
      brand: projects.brandName,
    })
    .from(sources)
    .innerJoin(runs, eq(runs.id, sources.runId))
    .innerJoin(projects, eq(projects.id, runs.projectId))
    .where(eq(sources.id, sourceId));
  if (source.checkStatus !== "pending") return;

  const runClaims = await db
    .select({ id: claims.id, text: claims.text })
    .from(claims)
    .where(eq(claims.runId, source.runId))
    .orderBy(asc(claims.id));
  const text = source.text ?? "";
  const checked = await judge(
    runClaims.map((claim) => claim.text),
    { url: source.url, title: source.title, text },
    source.brand,
    abortSignal,
  );
  const { missing, kept, dropped } = readCheck(checked.claims, runClaims.length, text);
  if (missing.length > 0) throw new Error(`The check left out claims ${missing.join(", ")}`);
  for (const quote of dropped) console.warn(`Dropped a quote of source ${sourceId}:`, quote);
  const rows = kept.map(({ claim, quote, stance }) => ({
    sourceId,
    claimId: runClaims[claim].id,
    quote,
    stance,
  }));

  await db.transaction(async (tx) => {
    const [finished] = await tx
      .update(sources)
      .set({ checkStatus: "done" })
      .where(and(eq(sources.id, sourceId), eq(sources.checkStatus, "pending")))
      .returning({ id: sources.id });
    if (!finished) return;
    await recordCost(tx, source.runId, "check", checked.cost);
    if (rows.length > 0) await tx.insert(evidence).values(rows);
  });
}

export function readCheck(checked: Checked[], claimCount: number, text: string) {
  const answered = new Set(checked.map(({ claim }) => claim));
  const missing = Array.from({ length: claimCount }, (_, claim) => claim).filter(
    (claim) => !answered.has(claim),
  );
  const quoted = checked.flatMap(({ claim, quotes }) =>
    quotes.map((quote) => ({ claim, ...quote })),
  );
  const isVerified = ({ claim, quote }: (typeof quoted)[number]) =>
    claim >= 0 &&
    claim < claimCount &&
    quote !== "" &&
    !quote.includes("\n") &&
    text.includes(quote);
  return {
    missing,
    kept: quoted.filter(isVerified),
    dropped: quoted.filter((quote) => !isVerified(quote)),
  };
}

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

type CountedOutcome = { outcome: Outcome; perModel: { stated: number }[] };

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
    perModel: trackedModels.map((_, index) => tally((claim) => claim.perModel[index].stated)),
    total: tally((claim) => claim.perModel.reduce((sum, { stated }) => sum + stated, 0)),
  };
}

export type Accuracy = ReturnType<typeof accuracy>;
