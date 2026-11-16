// Loads a listing page from mobile.de / Kleinanzeigen / AutoScout24 (server only).
import { decodeEntities, htmlToLines, listingSource } from "@/lib/listingParser";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "de-DE,de;q=0.9,en;q=0.6",
  "Cache-Control": "no-cache",
};

/** → { html } or { error, blocked } */
export async function fetchListingHtml(url, { allowRedirects = true, timeoutMs = 12000 } = {}) {
  const source = listingSource(url);
  if (!source) return { error: "Bitte einen Link von mobile.de, Kleinanzeigen oder AutoScout24 einfügen." };
  try {
    const res = await fetch(url, { headers: HEADERS, redirect: allowRedirects ? "follow" : "error", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!listingSource(res.url || url)) throw new Error("redirect");
    if (!res.ok) return { error: `${source} hat die Anfrage blockiert (${res.status}). Bitte den Text des Inserats einfügen.`, blocked: true };
    return { html: (await res.text()).slice(0, 3_000_000), source };
  } catch {
    return { error: `${source} ist gerade nicht erreichbar. Bitte den Text des Inserats einfügen.`, blocked: true };
  }
}

const strip = (s) =>
  decodeEntities(String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

/** The seller's free text of the listing (falls back to the page text) */
export function listingDescription(html) {
  const h = String(html || "");
  const kl = h.match(/id="viewad-description-text"[^>]*>([\s\S]*?)<\/p>/i)?.[1];
  if (kl) return strip(kl);
  const as = h.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (as) {
    try {
      const d = JSON.parse(as)?.props?.pageProps?.listingDetails;
      if (d?.description) return strip(d.description);
    } catch {
      /* ignore */
    }
  }
  for (const [, raw] of h.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(raw);
      const items = Array.isArray(data) ? data : data?.["@graph"] || [data];
      const d = items.find((x) => x?.description && String(x.description).length > 40)?.description;
      if (d) return strip(d);
    } catch {
      /* ignore */
    }
  }
  const md = h.match(/data-testid="vip-vehicle-description[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i)?.[1];
  if (md) return strip(md);
  return htmlToLines(h).join("\n").slice(0, 12000);
}
