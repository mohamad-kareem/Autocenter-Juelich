// "Ankauf-Check": finds comparable cars directly on AutoScout24 and Kleinanzeigen
// (server only, no AI needed). Same model, similar year / km / power / fuel / gearbox.

import { decodeEntities, normFuel, normGearbox, normMonthYear, normPower, parseListingHtml } from "@/lib/listingParser";
import { listingEvidence, regYear, riskChecks } from "@/lib/dealCheck";
import { listingKey, rankComparables, rankRoadsterAlternatives } from "@/lib/dealerMarket";
import { fetchListingHtml, listingDescription } from "@/lib/listingFetch";
import { vehicleIdentity } from "@/lib/vehicleIdentity";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "de-DE,de;q=0.9,en;q=0.6",
  "Cache-Control": "no-cache",
};

const BRAND_SLUG = { vw: "volkswagen", mercedes: "mercedes-benz", "škoda": "skoda", "citroën": "citroen" };

const slug = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const brandSlug = (b) => BRAND_SLUG[String(b || "").toLowerCase()] || slug(b);

/** model names to try: "Golf VII" → ["golf-vii", "golf"] */
function modelSlugs(vehicle) {
  const brand = String(vehicle.brand || "").toLowerCase();
  let model = String(vehicle.model || "").trim();
  if (!model) {
    // from the title: "Volkswagen Golf 1.4 TSI" → "Golf"
    const rest = String(vehicle.name || "").replace(new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`, "i"), "");
    model = rest.split(/\s+/)[0] || "";
  }
  const full = slug(model);
  const identity = vehicleIdentity(vehicle);
  const first = slug(identity.key.slice(identity.brand.length).trim());
  const roadster = identity.brand === "mini" && identity.variant === "roadster" ? "roadster" : "";
  return [...new Set([roadster, full, first].filter(Boolean))];
}

async function getHtml(url) {
  try {
    const res = await fetch(url, { headers: HEADERS, redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    return { html: await res.text() };
  } catch {
    return { error: "nicht erreichbar" };
  }
}

const digits = (s) => {
  const d = String(s ?? "").replace(/[^\d]/g, "");
  return d ? Number(d) : null;
};

/* ------------------------------ AutoScout24 ------------------------------ */

const AS_FUEL = { Benzin: "B", Diesel: "D", Elektro: "E" };
const AS_GEAR = { Schaltgetriebe: "M", Automatik: "A" };

function asUrl({ make, model, f, page }) {
  const q = new URLSearchParams({ atype: "C", cy: "D", ustate: "N,U", sort: "standard", desc: "0", damaged_listing: "exclude" });
  if (f.yearFrom) q.set("fregfrom", String(f.yearFrom));
  if (f.yearTo) q.set("fregto", String(f.yearTo));
  if (f.kmFrom != null) q.set("kmfrom", String(f.kmFrom));
  if (f.kmTo) q.set("kmto", String(f.kmTo));
  if (f.fuel && AS_FUEL[f.fuel]) q.set("fuel", AS_FUEL[f.fuel]);
  if (f.gear && AS_GEAR[f.gear]) q.set("gear", AS_GEAR[f.gear]);
  if (f.kwFrom) {
    q.set("powerfrom", String(f.kwFrom));
    q.set("powerto", String(f.kwTo));
    q.set("powertype", "kw");
  }
  if (page > 1) q.set("page", String(page));
  return `https://www.autoscout24.de/lst/${make}/${model}?${q}`;
}

function parseAutoScout(html) {
  const m = String(html).match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  let listings;
  try {
    listings = JSON.parse(m[1])?.props?.pageProps?.listings;
  } catch {
    return null;
  }
  if (!Array.isArray(listings)) return null;
  return listings
    .filter((l) => !l?.vehicle?.isCurrentlyDamaged)
    .map((l) => {
      const v = l.vehicle || {};
      const fr = normMonthYear(l.tracking?.firstRegistration);
      const detail = (label) => (l.vehicleDetails || []).find((d) => label.test(d.ariaLabel || ""))?.data || "";
      return {
        title: [v.make, v.model, v.modelVersionInput].filter(Boolean).join(" ").slice(0, 120),
        price: Number(l.price?.priceRaw) || digits(l.tracking?.price),
        year: regYear(fr),
        mileage: digits(l.tracking?.mileage),
        kw: normPower(detail(/^Leistung$/i)).kw,
        fuel: normFuel(detail(/Kraftstoff/i)),
        gearbox: normGearbox(detail(/Getriebe/i)),
        seller: l.seller?.type === "Private" ? "Privat" : l.seller?.type === "Dealer" || l.seller?.companyName ? "Händler" : "",
        source: "AutoScout24",
        url: l.url ? `https://www.autoscout24.de${l.url}` : "",
      };
    });
}

async function searchAutoScout(vehicle, f) {
  const make = brandSlug(vehicle.brand);
  if (!make) return { rows: [], note: "Marke unbekannt" };
  const identity = vehicleIdentity(vehicle);
  let fallback = null;
  for (const model of modelSlugs(vehicle)) {
    const first = await getHtml(asUrl({ make, model, f, page: 1 }));
    if (first.error === "HTTP 404") continue;
    if (first.error) return fallback || { rows: [], note: first.error, url: asUrl({ make, model, f, page: 1 }) };
    const rows = parseAutoScout(first.html);
    if (!rows) continue; // unknown model slug → next spelling
    let more = [];
    if (rows.length >= 20) {
      const second = await getHtml(asUrl({ make, model, f, page: 2 }));
      more = (second.html && parseAutoScout(second.html)) || [];
    }
    const offers = [...rows, ...more];
    const result = { rows: offers, url: asUrl({ make, model, f, page: 1 }) };
    if (identity.brand !== "mini" || !identity.variant || rankComparables(vehicle, offers).length) return result;
    if (rankRoadsterAlternatives(vehicle, offers).length) fallback = result;
  }
  return fallback || { rows: [], note: "Modell nicht gefunden" };
}

/* ------------------------------ Kleinanzeigen ------------------------------ */

const KA_FUEL = { Benzin: "benzin", Diesel: "diesel", Elektro: "elektro", "Hybrid (Benzin)": "hybrid", "Hybrid (Diesel)": "hybrid" };
const KA_GEAR = { Schaltgetriebe: "manuell", Automatik: "automatik" };

function kaUrl({ make, model, keyword, f }) {
  const parts = ["k0c216"];
  if (make && model) parts.push(`autos.marke_s:${make.replace(/-/g, "_")}`, `autos.model_s:${model.replace(/-/g, "_")}`);
  if (f.yearFrom) parts.push(`autos.ez_i:${f.yearFrom}%2C${f.yearTo}`);
  if (f.kmTo) parts.push(`autos.km_i:${f.kmFrom || 0}%2C${f.kmTo}`);
  if (f.fuel && KA_FUEL[f.fuel]) parts.push(`autos.fuel_s:${KA_FUEL[f.fuel]}`);
  if (f.gear && KA_GEAR[f.gear]) parts.push(`autos.shift_s:${KA_GEAR[f.gear]}`);
  if (f.psFrom) parts.push(`autos.power_i:${f.psFrom}%2C${f.psTo}`);
  const path = keyword ? `${encodeURIComponent(keyword)}/` : "";
  return `https://www.kleinanzeigen.de/s-autos/${path}${parts.join("+")}`;
}

function parseKleinanzeigen(html) {
  const chunks = String(html).split(/<article\b[^>]*data-adid=/i).slice(1);
  return chunks.map((c) => {
    const href = c.match(/data-href="([^"]+)"/)?.[1] || "";
    const title = decodeEntities(c.match(/"title":"((?:[^"\\]|\\.)*)"/)?.[1] || "").replace(/\\"/g, '"');
    const text = decodeEntities(c.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    const ez = text.match(/EZ\s*(\d{1,2}\/\d{4})/)?.[1] || "";
    return {
      title: title.slice(0, 120),
      price: digits(text.match(/(\d{1,3}(?:\.\d{3})+|\d{3,6})\s*€/)?.[1]),
      year: regYear(ez),
      mileage: digits(text.match(/(\d{1,3}(?:\.\d{3})+|\d{1,6})\s*km\b/)?.[1]),
      kw: normPower(text.match(/\d{2,3}\s*(?:PS|kW)/i)?.[0] || "").kw,
      fuel: normFuel(text.match(/Kraftstoffart\s*(Benzin|Diesel|Elektro|Hybrid|Autogas|Erdgas)/i)?.[1]),
      gearbox: normGearbox(text.match(/Getriebe\s*(Automatik|Schaltgetriebe|Manuell)/i)?.[1]),
      seller: /gewerblich|händler/i.test(text) ? "Händler" : "",
      source: "Kleinanzeigen",
      url: href ? `https://www.kleinanzeigen.de${href}` : "",
      damaged: Boolean(listingEvidence(/unfall(wagen|schaden|fahrzeug)|motorschaden|getriebeschaden|\bdefekt\b|nur (?:für )?export|bastlerfahrzeug/i, `${title}\n${text}`)),
    };
  });
}

async function searchKleinanzeigen(vehicle, f) {
  const make = brandSlug(vehicle.brand);
  const models = modelSlugs(vehicle);
  const identity = vehicleIdentity(vehicle);
  const miniVariant = identity.brand === "mini" && identity.variant;
  const keyword = miniVariant ? `${identity.key} ${miniVariant}` : [vehicle.brand, models[models.length - 1]].filter(Boolean).join(" ");
  const keywordUrl = kaUrl({ keyword, f });
  const tries = [
    ...(miniVariant ? [keywordUrl] : []),
    ...models.map((model) => kaUrl({ make, model, f })),
    keywordUrl,
  ];
  if (identity.brand === "mini" && identity.variant === "roadster") tries.push(kaUrl({ keyword: `${identity.key} Cabrio`, f }));
  let fallback = null;
  for (const url of new Set(tries)) {
    const r = await getHtml(url);
    if (r.error) return fallback || { rows: [], note: r.error, url };
    const rows = parseKleinanzeigen(r.html).filter((x) => !x.damaged);
    if (rows.length && (!miniVariant || rankComparables(vehicle, rows).length)) return { rows, url };
    if (rankRoadsterAlternatives(vehicle, rows).length) fallback = { rows, url };
  }
  return fallback || { rows: [], note: "keine Treffer" };
}

/* ------------------------------ public ------------------------------ */

function filtersFor(vehicle, wide) {
  const yr = regYear(vehicle.firstRegistration);
  const km = Number(vehicle.mileage) || null;
  const p = normPower(vehicle.power || "", { kw: undefined, ps: vehicle.powerPs ?? undefined });
  const y = yr ? Math.floor(yr) : null;
  const spread = wide ? 0.5 : 0.3;
  return {
    yearFrom: y ? y - (wide ? 2 : 1) : null,
    yearTo: y ? y + (wide ? 2 : 1) : null,
    kmFrom: km != null ? Math.max(0, Math.round((km * (1 - spread)) / 1000) * 1000) : null,
    kmTo: km != null ? Math.round((km * (1 + spread)) / 1000) * 1000 + 5000 : null,
    fuel: vehicle.fuel || "",
    gear: vehicle.gearbox || "",
    kwFrom: !wide && p.kw ? Math.floor(p.kw * 0.85) : null,
    kwTo: !wide && p.kw ? Math.ceil(p.kw * 1.15) : null,
    psFrom: !wide && p.ps ? Math.floor(p.ps * 0.85) : null,
    psTo: !wide && p.ps ? Math.ceil(p.ps * 1.15) : null,
    kw: p.kw,
  };
}

/**
 * Comparable listings for the car. Tries a narrow search first, then a wider one
 * when fewer than 6 cars were found.
 * → { comps: [...], searches: [{ source, url, count, note }] }
 */
export async function searchComparables(vehicle) {
  if (!vehicleIdentity(vehicle).key) return { comps: [], searches: [] };
  let comps = [];
  let alternatives = [];
  let searches = [];
  for (const wide of [false, true]) {
    const f = filtersFor(vehicle, wide);
    const [as, ka] = await Promise.all([searchAutoScout(vehicle, f), searchKleinanzeigen(vehicle, f)]);
    searches = [
      { source: "AutoScout24", url: as.url || "", count: as.rows.length, note: as.note || "", wide },
      { source: "Kleinanzeigen", url: ka.url || "", count: ka.rows.length, note: ka.note || "", wide },
    ];
    const rows = [...as.rows, ...ka.rows].map((row) => ({ ...row, origin: "live" }));
    comps = rankComparables(vehicle, [...comps, ...rows]);
    alternatives = rankRoadsterAlternatives(vehicle, [...alternatives, ...rows]);
    if (comps.length >= 6) break;
  }
  return { comps: comps.slice(0, 30), alternatives: alternatives.slice(0, 30), searches };
}

export async function verifyResearchListings(vehicle, candidates, live) {
  const seen = new Set([listingKey(vehicle.url), ...live.map((row) => row.key)]);
  const urls = [];
  for (const candidate of candidates) {
    const key = listingKey(candidate?.url);
    if (!key || seen.has(key) || !String(candidate.url).startsWith("https://")) continue;
    seen.add(key);
    urls.push(candidate.url);
    if (urls.length === 6) break;
  }
  const results = await Promise.allSettled(urls.map(async (url) => {
    const page = await fetchListingHtml(url, { allowRedirects: false });
    if (!page.html) return null;
    const listing = parseListingHtml(page.html, url);
    const description = listingDescription(page.html);
    const risks = riskChecks(listing, description);
    if (risks.some((risk) => risk.level === "critical" || risk.text.startsWith("Unfall/Vorschaden"))) return null;
    return {
      ...listing, title: listing.name, price: listing.adPrice, year: regYear(listing.firstRegistration), origin: "live",
    };
  }));
  const verified = results.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
  return rankComparables(vehicle, [...live, ...verified]);
}
