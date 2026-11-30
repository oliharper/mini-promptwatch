import { z } from "zod";
import savedPages from "#sources/fake-sources.json" with { type: "json" };
import { pageResult } from "#sources/reading.ts";
import { isOnSite } from "#sources/site.ts";
import { judgeModel, judgeWith } from "#verdicts/models.ts";
import { readCheck } from "#verdicts/check.ts";
import { brandPagesDisagree, type Label, outcome, sourceLabel } from "#verdicts/verdicts.ts";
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

for (const { claim } of evalSet.cases) {
  if (!evalSet.claims.includes(claim)) throw new Error(`Unknown claim: ${claim}`);
}
const urls = [...new Set(evalSet.cases.map((pair) => pair.url))];
const labelledClaims = [...new Set(evalSet.cases.map((pair) => pair.claim))];

const judge = judgeWith(judgeModel);
const signal = AbortSignal.timeout(10 * 60_000);
const checks = await Promise.all(
  urls.map(async (url) => {
    const page = pages[url];
    if (page?.status !== "read") throw new Error(`No saved text for ${url}`);
    const { claims, cost } = await judge(
      evalSet.claims,
      { url, title: page.title, text: page.text },
      evalSet.brand,
      signal,
    );
    return { url, cost, ...readCheck(claims, evalSet.claims.length, page.text) };
  }),
);

const verdicts = checks.flatMap(({ url, kept }) =>
  labelledClaims.map((claim) => {
    const quotes = kept.filter((quote) => evalSet.claims[quote.claim] === claim);
    const expected = evalSet.cases.find((pair) => pair.url === url && pair.claim === claim);
    return {
      url,
      claim,
      expected,
      got: sourceLabel(quotes.map((quote) => quote.stance)),
      quotes,
      onBrandSite: isOnSite(url, evalSet.website),
    };
  }),
);

console.log(
  `Judge eval: ${evalSet.brand}, ${urls.length} pages, ${evalSet.cases.length} labelled pairs\n`,
);
for (const { url, cost, missing, dropped } of checks) {
  console.log(
    `${url}  $${cost.usd.toFixed(4)}  left out ${missing.length} claims  dropped ${dropped.length} quotes`,
  );
  for (const { claim, quote } of dropped) console.log(`    dropped for ${claim}: «${quote}»`);
}

const printQuotes = (quotes: (typeof verdicts)[number]["quotes"]) => {
  for (const { quote, stance } of quotes) console.log(`    ${stance}: «${quote}»`);
};

const results = verdicts.flatMap(({ expected, ...verdict }) =>
  expected ? [{ ...verdict, expected: expected.expected, why: expected.why }] : [],
);
const mismatches = results.filter((result) => result.got !== result.expected);
console.log(`\nMismatches: ${mismatches.length}`);
for (const { url, claim, expected, why, got, quotes } of mismatches) {
  console.log(`\n${url}\n  ${claim}\n  expected ${expected} (${why}), got ${got}`);
  printQuotes(quotes);
}

const unlabelled = verdicts.filter(
  (verdict) => !verdict.expected && verdict.got !== "Nothing relevant",
);
console.log(`\nUnlabelled pairs the check found something in: ${unlabelled.length}`);
for (const { url, claim, got, quotes } of unlabelled) {
  console.log(`\n${url}\n  ${claim}\n  got ${got}`);
  printQuotes(quotes);
}

console.log(`\nPage verdicts: ${results.length - mismatches.length} of ${results.length} agree`);
for (const expected of label.options) {
  const pairs = results.filter((result) => result.expected === expected);
  const agreed = pairs.filter((pair) => pair.got === expected).length;
  console.log(`  expected ${expected}: ${agreed} of ${pairs.length}`);
}

const claims = [...Map.groupBy(verdicts, (verdict) => verdict.claim)].map(([claim, pairs]) => {
  const expected = pairs.map(({ expected, onBrandSite }) => ({
    label: expected?.expected ?? ("Nothing relevant" satisfies Label),
    onBrandSite,
  }));
  const got = pairs.map(({ got, onBrandSite }) => ({ label: got, onBrandSite }));
  return {
    claim,
    expectedOutcome: outcome(expected),
    gotOutcome: outcome(got),
    expectedFlag: brandPagesDisagree(expected),
    gotFlag: brandPagesDisagree(got),
  };
});

const outcomeMisses = claims.filter((claim) => claim.expectedOutcome !== claim.gotOutcome);
console.log(
  `\nOutcomes over these pages (unlabelled pairs count as Nothing relevant): ${claims.length - outcomeMisses.length} of ${claims.length} claims agree`,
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
