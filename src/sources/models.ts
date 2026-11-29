import { generateText, Output } from "ai";
import { z } from "zod";
import { type ClaimsModel, claimsModel } from "../claims/models.ts";
import type { Mode } from "../runs/models.ts";
import savedPages from "./fake-sources.json" with { type: "json" };
import { type PageResult, readPage } from "./reading.ts";
import { findCandidates } from "./site.ts";

export type FindCandidates = (website: string, abortSignal: AbortSignal) => Promise<string[]>;

export type PickSources = (
  claims: string[],
  urls: string[],
  brand: string,
  abortSignal: AbortSignal,
) => Promise<number[]>;

export type Read = (url: string, abortSignal: AbortSignal) => Promise<PageResult>;

export function sourceSteps(mode: Mode) {
  if (mode === "fake") return { find: fakeFind, pick: fakePick, read: fakeRead };
  return { find: findCandidates, pick: pickWith(claimsModel), read: readPage };
}

const pickedPages = z.object({ pages: z.array(z.number().int()) });

export function pickWith(settings: ClaimsModel): PickSources {
  return async (claims, urls, brand, abortSignal) => {
    const { output } = await generateText({
      ...settings,
      system: pickingInstructions(brand),
      prompt: [
        "Claims:",
        ...claims.map((claim) => `- ${claim}`),
        "",
        "Addresses:",
        ...urls.map((url, index) => `${index}. ${url}`),
      ].join("\n"),
      output: Output.object({ schema: pickedPages }),
      maxRetries: 0,
      abortSignal,
    });
    return output.pages;
  };
}

type Saved = { candidates: string[]; picked: string[]; sources: Record<string, PageResult> };

const saved = savedPages as unknown as Saved;

const fakeFind: FindCandidates = async () => saved.candidates;

const fakePick: PickSources = async (_claims, urls) => saved.picked.map((url) => urls.indexOf(url));

const fakeRead: Read = async (url) =>
  saved.sources[url] ?? { finalUrl: url, status: "failed", error: "Not saved for fake mode" };

const pickingInstructions = (brand: string) => `\
You choose which pages of ${brand}'s website to read, so that each claim below can be checked against what ${brand}'s own site says.

You get the claims that AI assistants made about ${brand} and a numbered list of addresses on ${brand}'s site. Only the pages you choose are read, and a claim whose page is not read cannot be checked. So:
- choose the pages most likely to state the facts the claims are about, judging each page by its address, since that is all you see: a pricing page for claims about prices and plans, a product or feature page for claims about what a product does;
- cover every kind of claim before adding a second page for the same kind;
- prefer the brand's own pages that describe what it offers now over blog posts, news, events and job ads, which state facts in passing or describe the past;
- leave out a page that repeats another, such as the same page in another language.

Choose at most 15 pages, most useful first, and return their numbers.

Think the problem through before you answer.`;
