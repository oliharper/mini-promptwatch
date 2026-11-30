import { notFound } from "next/navigation";
import { getQuote } from "#verdicts/verdicts.ts";
import { TextLink } from "#app/components.tsx";
import { loadRun } from "#app/projects/[id]/runs/[runId]/load-run.ts";
import { RunFrame } from "#app/projects/[id]/runs/[runId]/run-frame.tsx";

const NEIGHBOURS = 3;

export default async function QuotePage({
  params,
}: PageProps<"/projects/[id]/runs/[runId]/quotes/[quoteId]">) {
  const { id, runId, quoteId } = await params;
  const loaded = await loadRun(id, runId);
  const quote = await getQuote(runId, quoteId);
  if (!quote) notFound();

  const address = quote.finalUrl ?? quote.url;
  const lines = (quote.text ?? "").split("\n");
  const at = lines.findIndex((line) => line.includes(quote.quote));
  const first = Math.max(0, at - NEIGHBOURS);
  const shown = lines.slice(first, at + NEIGHBOURS + 1);

  return (
    <RunFrame
      loaded={loaded}
      crumbs={[
        { label: "Claims", href: `${loaded.href}/claims` },
        { label: "Claim details", href: `${loaded.href}/claims/${quote.claimId}` },
        { label: "Quote" },
      ]}
      title={quote.claim}
      description={`The quote that ${quote.stance === "related" ? "relates to" : quote.stance} this claim, highlighted in the text read from the page. Page date: ${quote.published ?? "none"}.`}
    >
      <section aria-label="Page text" className="rounded-lg border border-neutral-200 p-4">
        <h2 className="font-medium">{quote.title ?? address}</h2>
        {shown.map((line, index) => (
          <p key={index} className="mt-2 text-neutral-700">
            {first + index === at ? <Highlighted line={line} quote={quote.quote} /> : line}
          </p>
        ))}
      </section>
      <p className="mt-4 break-all text-neutral-500">
        Original: <TextLink href={address}>{address}</TextLink>
      </p>
    </RunFrame>
  );
}

function Highlighted({ line, quote }: { line: string; quote: string }) {
  const start = line.indexOf(quote);
  return (
    <>
      {line.slice(0, start)}
      <mark className="bg-yellow-100">{quote}</mark>
      {line.slice(start + quote.length)}
    </>
  );
}
