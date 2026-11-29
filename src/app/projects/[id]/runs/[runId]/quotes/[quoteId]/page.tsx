import { notFound } from "next/navigation";
import { getRun } from "#runs/runs.ts";
import { getQuote } from "#verdicts/verdicts.ts";
import { TextLink } from "#app/components.tsx";

const NEIGHBOURS = 3;

export default async function QuotePage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/quotes/[quoteId]">) {
  const { id, runId, quoteId } = await params;
  const run = await getRun(id, runId);
  const quote = run && (await getQuote(runId, quoteId));
  if (!quote) notFound();

  const address = quote.finalUrl ?? quote.url;
  const lines = (quote.text ?? "").split("\n");
  const at = lines.findIndex((line) => line.includes(quote.quote));
  const first = Math.max(0, at - NEIGHBOURS);
  const shown = lines.slice(first, at + NEIGHBOURS + 1);

  return (
    <main>
      <TextLink href={`/projects/${id}/runs/${runId}`}>Back to the run</TextLink>
      <h1 className="mt-6 text-3xl font-bold">{quote.claim}</h1>
      <p className="mt-2 text-neutral-500">
        The quote that {quote.stance === "related" ? "relates to" : quote.stance} this claim,
        highlighted in the text read from the page. Page date: {quote.published ?? "none"}.
      </p>
      <section aria-label="Page text" className="mt-4 rounded-md border border-neutral-300 p-4">
        <h2 className="font-bold">{quote.title ?? address}</h2>
        {shown.map((line, index) => (
          <p key={index} className="mt-2">
            {first + index === at ? <Highlighted line={line} quote={quote.quote} /> : line}
          </p>
        ))}
      </section>
      <p className="mt-4 break-all">
        Original: <TextLink href={address}>{address}</TextLink>
      </p>
    </main>
  );
}

function Highlighted({ line, quote }: { line: string; quote: string }) {
  const start = line.indexOf(quote);
  return (
    <>
      {line.slice(0, start)}
      <mark>{quote}</mark>
      {line.slice(start + quote.length)}
    </>
  );
}
