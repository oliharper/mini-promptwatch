import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";
import { z } from "zod";

export const pageResult = z.discriminatedUnion("status", [
  z.object({
    finalUrl: z.string(),
    status: z.literal("read"),
    title: z.string().nullable(),
    published: z.string().nullable(),
    text: z.string(),
  }),
  z.object({ finalUrl: z.string(), status: z.literal("failed"), error: z.string() }),
]);

export type PageResult = z.infer<typeof pageResult>;

const headers = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
};

export function request(url: string, abortSignal: AbortSignal) {
  return fetch(url, {
    headers,
    signal: AbortSignal.any([abortSignal, AbortSignal.timeout(15_000)]),
  });
}

export async function fetchPage(url: string, abortSignal: AbortSignal) {
  const response = await request(url, abortSignal);
  if (response.status >= 500 || response.status === 429) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response;
}

export async function readPage(url: string, abortSignal: AbortSignal): Promise<PageResult> {
  const response = await fetchPage(url, abortSignal);
  const finalUrl = response.url;
  if (!response.ok) return { finalUrl, status: "failed", error: `HTTP ${response.status}` };
  const type = response.headers.get("content-type")?.split(";")[0] ?? "unknown type";
  if (!type.includes("html"))
    return { finalUrl, status: "failed", error: `Not a web page: ${type}` };

  const { document } = parseHTML(await response.text());
  // Declarative shadow DOM repeats the text it renders, such as a price shown as "245245".
  for (const template of document.querySelectorAll("template")) template.remove();
  const page = await Defuddle(document, finalUrl, {
    removeHiddenElements: false,
    removeLowScoring: false,
  });
  const content = parseHTML(`<!doctype html><html><body>${page.content}</body></html>`);
  const lines = [page.description, ...blockLines(content.document.body)];

  return {
    finalUrl,
    status: "read",
    title: page.title || null,
    published: page.published || null,
    text: lines.filter(Boolean).join("\n"),
  };
}

const BLOCKS = new Set(
  "ADDRESS ARTICLE ASIDE BLOCKQUOTE BR DD DIV DL DT FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION TABLE TBODY TFOOT THEAD UL".split(
    " ",
  ),
);

const isElement = (node: Node): node is Element => node.nodeType === node.ELEMENT_NODE;

function blockLines(root: Element) {
  const lines: string[] = [];
  let line = "";
  const endLine = () => {
    if (squash(line)) lines.push(squash(line));
    line = "";
  };
  const visit = (node: Node) => {
    if (node.nodeType === node.TEXT_NODE) {
      line += node.textContent;
      return;
    }
    if (!isElement(node)) return;
    if (node.tagName === "TR") {
      endLine();
      lines.push([...node.children].map((cell) => squash(cell.textContent)).join(" | "));
      return;
    }
    const isBlock = BLOCKS.has(node.tagName);
    if (isBlock) endLine();
    for (const child of node.childNodes) visit(child);
    if (isBlock) endLine();
  };
  visit(root);
  endLine();
  return lines;
}

const squash = (text: string | null) =>
  (text ?? "").replaceAll("**", "").replace(/\s+/g, " ").trim();
