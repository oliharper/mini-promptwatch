import { z } from "zod";
import savedPages from "#sources/fake-sources.json" with { type: "json" };
import { pageResult } from "#sources/reading.ts";
import { isOnSite } from "#sources/site.ts";
import { judgeModel, judgeWith } from "#verdicts/models.ts";
import { type Label, outcome, readCheck, sourceLabel } from "#verdicts/verdicts.ts";
import labelled from "./judge-cases.json" with { type: "json" };

const label = z.enum(["Supports", "Contradicts", "Mixed", "Nothing relevant"]);

const evalSet = z
  .object({
    brand: z.string(),
    website: z.string(),
    claims: z.array(z.string()),
    cases: z.array(
      z.object({ url: z.string(), claim: z.string(), expected: label, why: z.string() }),
    ),
  })
  .parse(labelled);
const pages = z.object({ sources: z.record(z.string(), pageResult) }).parse(savedPages).sources;

const judge = judgeWith(judgeModel);
const signal = AbortSignal.timeout(10 * 60_000);
const urls = [...new Set(evalSet.cases.map((pair) => pair.url))];

const checks = await Promise.all(
  urls.map(async (url) => {
    const page = pages[url];
    if (page?.status !== "read") throw new Error(`No saved text for ${url}`);
    const started = Date.now();
    const { claims, cost } = await judge(
      evalSet.claims,
      { url, title: page.title, text: page.text },
      evalSet.brand,
      signal,
    );
    const seconds = Math.round((Date.now() - started) / 1000);
    return { url, cost, seconds, ...readCheck(claims, evalSet.claims.length, page.text) };
  }),
);

const results = evalSet.cases.map((pair) => {
  const claim = evalSet.claims.indexOf(pair.claim);
  if (claim === -1) throw new Error(`Unknown claim: ${pair.claim}`);
  const check = checks.find((done) => done.url === pair.url);
  const quotes = check?.kept.filter((quote) => quote.claim === claim) ?? [];
  return {
    ...pair,
    got: sourceLabel(quotes.map((quote) => quote.stance)),
    quotes,
    onBrandSite: isOnSite(pair.url, evalSet.website),
  };
});

console.log(
  `Judge eval: ${evalSet.brand}, ${urls.length} pages, ${results.length} labelled pairs\n`,
);
for (const { url, cost, seconds, missing, dropped } of checks) {
  console.log(
    `${url}  $${cost.usd.toFixed(4)}  ${seconds} s  left out ${missing.length} claims  dropped ${dropped.length} quotes`,
  );
}

const mismatches = results.filter((result) => result.got !== result.expected);
console.log(`\nMismatches: ${mismatches.length}`);
for (const { url, claim, expected, why, got, quotes } of mismatches) {
  console.log(`\n${url}\n  ${claim}\n  expected ${expected} (${why}), got ${got}`);
  for (const { quote, stance } of quotes) console.log(`    ${stance}: «${quote}»`);
}

const labelledAs = (expected: Label) => results.filter((result) => result.expected === expected);
const agreeing = results.length - mismatches.length;
console.log(`\nPage verdicts: ${agreeing} of ${results.length} agree`);
for (const expected of label.options) {
  const pairs = labelledAs(expected);
  const agreed = pairs.filter((pair) => pair.got === expected).length;
  console.log(`  expected ${expected}: ${agreed} of ${pairs.length}`);
}

const needsUpdate = (labels: { label: Label; onBrandSite: boolean }[]) => {
  const onBrandSite = labels.filter((page) => page.onBrandSite).map((page) => page.label);
  return (
    onBrandSite.includes("Mixed") ||
    (onBrandSite.includes("Supports") && onBrandSite.includes("Contradicts"))
  );
};
const claims = [...Map.groupBy(results, (result) => result.claim)].map(([claim, pairs]) => {
  const expected = pairs.map(({ expected, onBrandSite }) => ({ label: expected, onBrandSite }));
  const got = pairs.map(({ got, onBrandSite }) => ({ label: got, onBrandSite }));
  return {
    claim,
    expectedOutcome: outcome(expected),
    gotOutcome: outcome(got),
    expectedFlag: needsUpdate(expected),
    gotFlag: needsUpdate(got),
  };
});

const outcomeMisses = claims.filter((claim) => claim.expectedOutcome !== claim.gotOutcome);
console.log(
  `\nOutcomes over these pages: ${claims.length - outcomeMisses.length} of ${claims.length} claims agree`,
);
for (const { claim, expectedOutcome, gotOutcome } of outcomeMisses) {
  console.log(`  ${claim}: expected ${expectedOutcome}, got ${gotOutcome}`);
}

const flagMisses = claims.filter((claim) => claim.expectedFlag !== claim.gotFlag);
const expectedFlags = claims.filter((claim) => claim.expectedFlag).length;
console.log(`\nNeeds update: ${expectedFlags} expected, ${flagMisses.length} differ`);
for (const { claim, expectedFlag } of flagMisses) {
  console.log(`  ${claim}: ${expectedFlag ? "expected, not flagged" : "flagged, not expected"}`);
}

const usd = checks.reduce((sum, { cost }) => sum + cost.usd, 0);
console.log(`\nCost: $${usd.toFixed(4)}`);
