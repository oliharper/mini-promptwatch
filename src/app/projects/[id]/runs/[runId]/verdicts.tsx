import type { CountedClaim } from "#claims/claims.ts";
import { trackedModels } from "#runs/models.ts";
import type { Source } from "#sources/sources.ts";
import type { Accuracy, Evidence, Flag, SpeakingSource } from "#verdicts/verdicts.ts";
import { TextLink } from "#app/components.tsx";

const stanceNames = { supports: "Supports", contradicts: "Contradicts", related: "Related" };

export function AccuracyTable({ accuracy }: { accuracy: Accuracy }) {
  const rows = [
    ...trackedModels.map((model, index) => ({ name: model.name, ...accuracy.perModel[index] })),
    { name: "All models", ...accuracy.total },
  ];

  return (
    <table>
      <thead>
        <tr>
          <th />
          {["Accuracy", "Conflicting", "Inconclusive"].map((title) => (
            <th key={title} scope="col" className="px-4 py-2 text-left">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, stated, confirmed, conflicting, inconclusive }) => (
          <tr key={name} className="border-t border-neutral-300">
            <th scope="row" className="py-2 pr-4 text-left">
              {name}
            </th>
            <td className="px-4 py-2">
              {stated === 0
                ? "No claims"
                : `${confirmed} of ${stated} confirmed · ${Math.round((confirmed / stated) * 100)}%`}
            </td>
            <td className="px-4 py-2">{conflicting}</td>
            <td className="px-4 py-2">{inconclusive}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type PagesSayProps = { sources: SpeakingSource[]; silentSources: number; quoteHref: string };

export function PagesSay({ sources, silentSources, quoteHref }: PagesSayProps) {
  const unsettled = sources.filter(({ label }) => label === "Nothing relevant");

  return (
    <>
      <h4 className="mt-4 font-bold">What the pages say</h4>
      <SourceVerdicts
        sources={sources.filter(({ label }) => label !== "Nothing relevant")}
        quoteHref={quoteHref}
      />
      {unsettled.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer">
            {unsettled.length} {unsettled.length === 1 ? "page is" : "pages are"} about it without
            settling it
          </summary>
          <SourceVerdicts sources={unsettled} quoteHref={quoteHref} />
        </details>
      )}
      {silentSources > 0 && (
        <p className="mt-2 text-neutral-500">
          {silentSources} other {silentSources === 1 ? "page says" : "pages say"} nothing about it.
        </p>
      )}
    </>
  );
}

function SourceVerdicts({ sources, quoteHref }: Omit<PagesSayProps, "silentSources">) {
  return (
    <ul className="mt-2 grid gap-3">
      {sources.map(({ source, label, quotes }) => (
        <li key={source.id}>
          <p>
            <span className="font-bold">{label}</span> · <PageName source={source} />
          </p>
          <Quotes quotes={quotes} quoteHref={quoteHref} />
        </li>
      ))}
    </ul>
  );
}

function PageName({ source }: { source: Source }) {
  return (
    <>
      <span className="break-all">
        <TextLink href={source.address}>{source.title ?? source.address}</TextLink>
      </span>{" "}
      <span className="text-neutral-500">
        · {source.onBrandSite ? "own site" : "other site"} · {source.published ?? "no date"}
      </span>
    </>
  );
}

function Quotes({ quotes, quoteHref }: { quotes: Evidence[]; quoteHref: string }) {
  return (
    <ul className="mt-1 grid gap-1">
      {quotes.map((quote) => (
        <li key={quote.id} className="border-l-4 border-neutral-300 pl-3">
          <span className="text-neutral-500">{stanceNames[quote.stance]}:</span> «{quote.quote}»{" "}
          <TextLink href={`${quoteHref}/${quote.id}`}>Check</TextLink>
        </li>
      ))}
    </ul>
  );
}

type NeedsUpdateProps = { flags: Flag<CountedClaim>[]; brand: string; quoteHref: string };

export function NeedsUpdate({ flags, brand, quoteHref }: NeedsUpdateProps) {
  if (flags.length === 0) {
    return (
      <p className="text-neutral-500">
        No page on {brand}&apos;s site states something that another of its pages contradicts.
      </p>
    );
  }

  return (
    <>
      <p className="mb-4 text-neutral-500">
        Pages on {brand}&apos;s site that disagree about a claim, so at least one of them is out of
        date. Each quote shows the page it is from and the page&apos;s date.
      </p>
      <ul className="grid gap-4">
        {flags.map(({ pages, claims }) => (
          <li key={pages.map((page) => page.id).join()} className="rounded-md border p-4">
            <h3 className="font-bold">
              {pages.length === 1 ? "A page disagrees with itself" : "Pages disagree"}
            </h3>
            <ul className="mt-1 grid gap-1">
              {pages.map((page) => (
                <li key={page.id}>
                  <PageName source={page} />
                </li>
              ))}
            </ul>
            <ul className="mt-3 grid gap-3">
              {claims.map(({ claim, supporting, contradicting }) => (
                <li key={claim.id}>
                  <p className="font-bold">{claim.text}</p>
                  <FlagQuotes title="Supports" quotes={supporting} quoteHref={quoteHref} />
                  <FlagQuotes title="Contradicts" quotes={contradicting} quoteHref={quoteHref} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

type FlagQuotesProps = {
  title: string;
  quotes: (Evidence & { source: Source })[];
  quoteHref: string;
};

function FlagQuotes({ title, quotes, quoteHref }: FlagQuotesProps) {
  return (
    <ul className="mt-1 grid gap-1">
      {quotes.map((quote) => (
        <li key={quote.id} className="border-l-4 border-neutral-300 pl-3">
          <span className="text-neutral-500">{title}:</span> «{quote.quote}»{" "}
          <span className="text-neutral-500">
            · {quote.source.title ?? quote.source.address} · {quote.source.published ?? "no date"}
          </span>{" "}
          <TextLink href={`${quoteHref}/${quote.id}`}>Check</TextLink>
        </li>
      ))}
    </ul>
  );
}
