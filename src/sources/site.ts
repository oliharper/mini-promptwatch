import { DOMParser, parseHTML } from "linkedom";
import { fetchPage, request } from "./reading.ts";

const MAX_CANDIDATES = 200;
const MAX_SITEMAPS = 10;

export function normalizeUrl(url: string) {
  const parsed = new URL(url);
  parsed.hash = "";
  const tracking = [...parsed.searchParams.keys()].filter((key) => key.startsWith("utm_"));
  for (const key of tracking) parsed.searchParams.delete(key);
  return parsed.href;
}

export function isOnSite(url: string, website: string) {
  const host = withoutWww(new URL(website).hostname);
  const hostname = withoutWww(new URL(url).hostname);
  return hostname === host || hostname.endsWith(`.${host}`);
}

const withoutWww = (hostname: string) => hostname.replace(/^www\./, "");

export async function findCandidates(website: string, abortSignal: AbortSignal) {
  const home = await fetchPage(website, abortSignal);
  const links = home.ok ? linksIn(await home.text(), home.url) : [];
  const sitemapped = await sitemapUrls(website, abortSignal);

  const onSite = [home.url, ...links, ...sitemapped].flatMap((url) => {
    const parsed = URL.parse(url);
    const isWebPage = parsed?.protocol === "https:" || parsed?.protocol === "http:";
    return isWebPage && isOnSite(url, website) ? [normalizeUrl(url)] : [];
  });
  return [...new Set(onSite)].toSorted((a, b) => a.length - b.length).slice(0, MAX_CANDIDATES);
}

function linksIn(html: string, baseUrl: string) {
  const { document } = parseHTML(html);
  return [...document.querySelectorAll("a[href]")].flatMap((link) => {
    const url = URL.parse(link.getAttribute("href") ?? "", baseUrl);
    return url ? [url.href] : [];
  });
}

async function sitemapUrls(website: string, abortSignal: AbortSignal) {
  const robots = await request(new URL("/robots.txt", website).href, abortSignal);
  const listed = robots.ok
    ? [...(await robots.text()).matchAll(/^sitemap:\s*(\S+)/gim)].map((match) => match[1])
    : [];
  const queue = listed.length > 0 ? listed : [new URL("/sitemap.xml", website).href];

  const urls: string[] = [];
  for (let index = 0; index < Math.min(queue.length, MAX_SITEMAPS); index++) {
    const response = await request(queue[index], abortSignal);
    if (!response.ok) continue;
    const xml = new DOMParser().parseFromString(await response.text(), "text/xml");
    const locations = [...xml.querySelectorAll("loc")].map((loc) => loc.textContent.trim());
    if (xml.querySelector("sitemapindex")) queue.push(...locations);
    else urls.push(...locations);
  }
  return urls;
}
