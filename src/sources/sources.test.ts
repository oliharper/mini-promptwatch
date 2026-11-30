import { createServer } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { z } from "zod";
import { claimMentions, claims } from "#claims/schema.ts";
import { db } from "#db/client.ts";
import { createProject } from "#projects/projects.ts";
import { FREE } from "#costs/costs.ts";
import { fakeModel } from "#models.ts";
import { answers, runs } from "#runs/schema.ts";
import { pickWith } from "./models.ts";
import { readPage } from "./reading.ts";
import { findCandidates } from "./site.ts";
import { getSources, processFailedReadJob, processPickJob, processReadJob } from "./sources.ts";

const pricingPage = `<!doctype html><html><head><title>Acme pricing</title>
<meta name="description" content="Plans from $10 a month."></head><body>
<nav><a href="/">Home</a> <a href="/pricing">Pricing</a> <a href="/about#team">About</a>
<a href="https://elsewhere.example/acme">Review</a> <a href="/features?utm_source=newsletter">Features</a></nav>
<main><h1>Pricing</h1>
<div><div><p>Starter</p><div><span>$</span><number-flow><template shadowrootmode="open"><span>10</span></template><span>10</span></number-flow><span>/month</span></div></div>
<div><p>Pro <span class="sr-only">most popular</span></p><div><span>$</span><span>25</span><span>/month</span></div></div></div>
<p>Markdown pages: **every plan** has a trial.</p>
<table><tr><th>Feature</th><th>Starter</th><th>Pro</th></tr><tr><td>Seats</td><td>1</td><td>5</td></tr></table>
</main></body></html>`;

let site = "";
const server = createServer((request, response) => {
  const html = (body: string) => response.writeHead(200, { "content-type": "text/html" }).end(body);
  const xml = (body: string) => response.writeHead(200, { "content-type": "text/xml" }).end(body);
  if (request.url === "/" || request.url === "/pricing") return html(pricingPage);
  if (request.url === "/robots.txt")
    return response.end(`Sitemap: ${site}/busy\nSitemap: ${site}/sitemap-index.xml`);
  if (request.url === "/sitemap-index.xml") {
    return xml(`<sitemapindex><sitemap><loc>${site}/sitemap.xml</loc></sitemap></sitemapindex>`);
  }
  if (request.url === "/sitemap.xml") {
    return xml(`<urlset><url><loc>${site}/pricing?plan=pro&amp;utm_source=x</loc></url>
      <url><loc>${site}/docs/getting-started</loc></url></urlset>`);
  }
  if (request.url === "/guide.pdf")
    return response.writeHead(200, { "content-type": "application/pdf" }).end();
  if (request.url === "/busy") return response.writeHead(503).end();
  if (request.url === "/redirect") {
    return response.writeHead(302, { location: `${site}/docs/getting-started` }).end();
  }
  if (request.url === "/docs/getting-started") return html("<p>Getting started</p>");
  response.writeHead(403).end();
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = z.object({ port: z.number() }).parse(server.address());
  site = `http://localhost:${port}`;
});
afterAll(() => {
  server.close();
});

const signal = new AbortController().signal;

async function runWithClaim(citations: string[]) {
  const projectId = await createProject({
    brandName: "Acme",
    websiteUrl: site,
    otherNames: [],
    competitors: [],
  });
  const [run] = await db.insert(runs).values({ projectId }).returning({ id: runs.id });
  const [answer] = await db
    .insert(answers)
    .values({
      runId: run.id,
      promptText: "Acme pricing?",
      trackedModel: "openai/gpt-6.2-sol",
      status: "done",
      text: "Acme Pro costs $25.",
      citations: citations.map((url) => ({ url })),
      claimsStatus: "done",
    })
    .returning({ id: answers.id });
  const [claim] = await db
    .insert(claims)
    .values({ runId: run.id, text: "Acme's Pro plan costs $25 per month." })
    .returning({ id: claims.id });
  await db.insert(claimMentions).values({
    answerId: answer.id,
    claimId: claim.id,
    text: "Acme's Pro plan costs $25 per month.",
    quote: "Acme Pro costs $25.",
  });
  return run.id;
}

test("candidates are the brand site's own addresses from its homepage and the sitemaps that answer, shortest first, without fragments or tracking", async () => {
  expect(await findCandidates(site, signal)).toEqual([
    `${site}/`,
    `${site}/about`,
    `${site}/pricing`,
    `${site}/features`,
    `${site}/pricing?plan=pro`,
    `${site}/docs/getting-started`,
  ]);
});

test("a page is read as its description and main content, one line per block in page order, a table row per line, hidden text kept, nothing repeated and markdown bold as plain text", async () => {
  const page = await readPage(`${site}/pricing`, signal);

  expect(page).toMatchObject({ status: "read", title: "Acme pricing" });
  const text = page.status === "read" ? page.text : "";
  expect(text.split("\n")[0]).toBe("Plans from $10 a month.");
  expect(text.split("\n")).toEqual(
    expect.arrayContaining([
      "Pro most popular",
      "$25/month",
      "Feature | Starter | Pro",
      "Seats | 1 | 5",
      "Markdown pages: every plan has a trial.",
    ]),
  );
  expect(text).not.toContain("1010");
});

test("a run reads the pages picked for its claims and the pages its answers cite, each once, where they lead, and keeps why a page was not read", async () => {
  const otherSite = `http://127.0.0.1:${new URL(site).port}`;
  const runId = await runWithClaim([
    `${site}/pricing?utm_source=openai`,
    `${site}/guide.pdf`,
    `${site}/private`,
    `${otherSite}/review`,
    `${otherSite}/redirect`,
  ]);
  const pick = pickWith({ model: fakeModel({ text: JSON.stringify({ pages: [2, 2, 99, 0] }) }) });

  await processPickJob({ data: { runId }, signal }, { find: findCandidates, pick });
  for (const source of await getSources(runId)) {
    await processReadJob({ data: { sourceId: source.id }, signal }, readPage);
  }

  const read = await getSources(runId);
  expect(
    read.map(({ url, finalUrl, picked, status, error }) => [url, finalUrl, picked, status, error]),
  ).toEqual([
    [`${site}/pricing`, `${site}/pricing`, true, "read", null],
    [`${site}/`, `${site}/`, true, "read", null],
    [`${site}/guide.pdf`, `${site}/guide.pdf`, false, "failed", "Not a web page: application/pdf"],
    [`${site}/private`, `${site}/private`, false, "failed", "HTTP 403"],
    [`${otherSite}/review`, `${otherSite}/review`, false, "failed", "HTTP 403"],
    [`${otherSite}/redirect`, `${site}/docs/getting-started`, false, "read", null],
  ]);
});

test("a server error is left to the queue's retries, and a page still failing after them is marked failed", async () => {
  const runId = await runWithClaim([`${site}/busy`]);
  await processPickJob(
    { data: { runId }, signal },
    { find: async () => [], pick: async () => ({ pages: [], cost: FREE }) },
  );
  const [busy] = await getSources(runId);

  await expect(processReadJob({ data: { sourceId: busy.id }, signal }, readPage)).rejects.toThrow(
    "HTTP 503",
  );
  await processFailedReadJob({
    data: { sourceId: busy.id },
    sourceOutput: { message: "HTTP 503" },
  });

  expect(await getSources(runId)).toMatchObject([{ status: "failed", error: "HTTP 503" }]);
});
