import { expect, test } from "vitest";
import { claims } from "#claims/schema.ts";
import { db } from "#db/client.ts";
import { createProject } from "#projects/projects.ts";
import { fakeModel } from "#models.ts";
import { trackedModels } from "#runs/models.ts";
import { runs } from "#runs/schema.ts";
import type { Read } from "#sources/models.ts";
import { sources } from "#sources/schema.ts";
import { getSources, processReadJob } from "#sources/sources.ts";
import { processCheckJob, processFailedCheckJob } from "./check.ts";
import { judgeWith } from "./models.ts";
import {
  accuracy,
  getEvidence,
  judgeClaims,
  needsUpdate,
  otherSitesDisagree,
  outcome,
} from "./verdicts.ts";

const signal = new AbortController().signal;

const [gpt, gemini] = trackedModels;

const pages: Record<string, string> = {
  "https://acme.example/pricing": "Pricing\nPro | $25/month\nStarter | $10/month",
  "https://acme.example/plans": "Plans\nPro plan: $29/month",
  "https://review.example/acme": "Acme review\nAcme Pro costs $25 a month.",
  "https://review.example/other": "Another tool entirely.",
};

const read: Read = async (url) => ({
  finalUrl: url,
  status: "read",
  title: null,
  published: null,
  text: pages[url],
});

async function readRun() {
  const projectId = await createProject({
    brandName: "Acme",
    websiteUrl: "https://acme.example",
    otherNames: [],
    competitors: [],
  });
  const [run] = await db.insert(runs).values({ projectId }).returning({ id: runs.id });
  await db.insert(claims).values([
    { runId: run.id, text: "Acme's Pro plan costs $25 per month." },
    { runId: run.id, text: "Acme's Starter plan costs $10 per month." },
  ]);
  const created = await db
    .insert(sources)
    .values(Object.keys(pages).map((url) => ({ runId: run.id, url, picked: false })))
    .returning({ id: sources.id });
  for (const { id } of created) await processReadJob({ data: { sourceId: id }, signal }, read);
  return { runId: run.id, sourceIds: created.map(({ id }) => id) };
}

const judgeSaying = (claims: unknown[]) =>
  judgeWith({ model: fakeModel({ text: JSON.stringify({ claims }) }) });

const says = (claim: number, ...quotes: [string, string][]) => ({
  claim,
  quotes: quotes.map(([quote, stance]) => ({ quote, stance })),
});

test("a read page is checked when it is on the brand's site or names the brand, and only quotes found on the page are kept", async () => {
  const { runId, sourceIds } = await readRun();
  expect((await getSources(runId)).map((source) => source.checkStatus)).toEqual([
    "pending",
    "pending",
    "pending",
    "skipped",
  ]);

  const judge = judgeSaying([
    says(0, ["Pro | $25/month", "supports"], ["Pro | $19/month", "contradicts"]),
    says(1, ["Starter | $10/month", "supports"]),
    says(7, ["Pricing", "related"]),
  ]);
  await processCheckJob({ data: { sourceId: sourceIds[0] }, signal }, judge);

  expect((await getEvidence(runId)).map(({ quote, stance }) => [quote, stance])).toEqual([
    ["Pro | $25/month", "supports"],
    ["Starter | $10/month", "supports"],
  ]);
  expect((await getSources(runId))[0].checkStatus).toBe("done");
});

test("a check that leaves out a claim is retried by the queue, and a page still failing after the retries is marked as not checked, with the error", async () => {
  const { runId, sourceIds } = await readRun();

  await expect(
    processCheckJob(
      { data: { sourceId: sourceIds[1] }, signal },
      judgeSaying([says(0, ["Pro plan: $29/month", "contradicts"])]),
    ),
  ).rejects.toThrow("The check left out claims 1");
  expect((await getSources(runId))[1].checkStatus).toBe("pending");
  expect(await getEvidence(runId)).toEqual([]);

  await processFailedCheckJob({
    data: { sourceId: sourceIds[1] },
    sourceOutput: { message: "The check left out claims 1" },
  });

  expect((await getSources(runId))[1]).toMatchObject({
    checkStatus: "failed",
    checkError: "The check left out claims 1",
  });
});

test("claims get their outcome from the brand's own pages first, brand pages that disagree need an update, and accuracy counts the statements of each outcome", async () => {
  const { runId, sourceIds } = await readRun();
  const [pricing, plans, review] = sourceIds;
  await processCheckJob(
    { data: { sourceId: pricing }, signal },
    judgeSaying([
      says(0, ["Pro | $25/month", "supports"]),
      says(1, ["Starter | $10/month", "supports"]),
    ]),
  );
  await processCheckJob(
    { data: { sourceId: plans }, signal },
    judgeSaying([says(0, ["Pro plan: $29/month", "contradicts"]), says(1)]),
  );
  await processCheckJob(
    { data: { sourceId: review }, signal },
    judgeSaying([says(0, ["Acme Pro costs $25 a month.", "supports"]), says(1)]),
  );
  const runClaims = (await db.select().from(claims)).filter((claim) => claim.runId === runId);
  const [pro, starter] = runClaims.map((claim) => ({
    ...claim,
    perModel: [
      { model: gpt, stated: 2 },
      { model: gemini, stated: 0 },
    ],
  }));

  const judged = judgeClaims([pro, starter], await getSources(runId), await getEvidence(runId));

  expect(
    judged.map((claim) => [claim.text, claim.outcome, claim.brandSiteDecides, claim.silentSources]),
  ).toEqual([
    ["Acme's Pro plan costs $25 per month.", "Conflicting", true, 0],
    ["Acme's Starter plan costs $10 per month.", "Confirmed", true, 2],
  ]);
  expect(judged[0].sources.map(({ label, onBrandSite }) => [label, onBrandSite])).toEqual([
    ["Supports", true],
    ["Contradicts", true],
    ["Supports", false],
  ]);
  expect(
    needsUpdate(judged).map(({ pages, claims }) => ({
      pages: pages.map((page) => page.url),
      claims: claims.map(({ claim, supporting, contradicting }) => [
        claim.text,
        supporting.map((quote) => quote.quote),
        contradicting.map((quote) => quote.quote),
      ]),
    })),
  ).toEqual([
    {
      pages: ["https://acme.example/pricing", "https://acme.example/plans"],
      claims: [
        ["Acme's Pro plan costs $25 per month.", ["Pro | $25/month"], ["Pro plan: $29/month"]],
      ],
    },
  ]);
  expect(accuracy(judged).total).toEqual({
    stated: 4,
    confirmed: 2,
    conflicting: 2,
    inconclusive: 0,
  });
});

test("other sites decide a claim only when the brand's pages settle nothing and they agree, and a mixed page settles nothing", () => {
  const brand = (label: "Supports" | "Contradicts" | "Mixed") => ({ label, onBrandSite: true });
  const other = (label: "Supports" | "Contradicts") => ({ label, onBrandSite: false });

  expect(outcome([brand("Supports"), other("Contradicts")])).toBe("Confirmed");
  expect(outcome([brand("Mixed"), other("Contradicts")])).toBe("Conflicting");
  expect(outcome([brand("Mixed")])).toBe("Inconclusive");
  expect(outcome([other("Contradicts"), other("Contradicts")])).toBe("Conflicting");
  expect(outcome([other("Supports"), other("Contradicts")])).toBe("Inconclusive");
  expect(otherSitesDisagree([other("Supports"), other("Contradicts")])).toBe(true);
  expect(otherSitesDisagree([brand("Supports"), other("Supports"), other("Contradicts")])).toBe(
    false,
  );
  expect(outcome([])).toBe("Inconclusive");
});
