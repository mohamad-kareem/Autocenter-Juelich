import { listingSource } from "./listingParser.js";
import { listingEvidence, regYear } from "./dealCheck.js";
import { sameVehicleType, vehicleIdentity, vehicleText } from "./vehicleIdentity.js";

// 5: prices adjusted to the km and year of the car, the same car on another portal no longer counts
// 6: with a weak data basis the value leans to the cheaper offers (a dealer must not buy on hope)
export const MARKET_MATCH_VERSION = 6;
const VALUE_PERCENTILE = { high: 0.5, medium: 0.45, low: 0.35 };

const KM_ELASTICITY = 0.4; // price ~ (km + 30.000)^-0.4 – more km, clearly less money
const KM_OFFSET = 30000;
const YEAR_STEP = 0.06; // one model year ≈ 6 % of the price
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** a comparable's price as if it had the km and the year of the car in question */
export function adjustedPrice(row, year, km) {
  let f = 1;
  if (km != null && row.mileage != null) f *= clamp(((Number(row.mileage) + KM_OFFSET) / (Number(km) + KM_OFFSET)) ** KM_ELASTICITY, 0.8, 1.2);
  if (year != null && row.year != null) f *= clamp((1 - YEAR_STEP) ** (Math.floor(row.year) - Math.floor(year)), 0.85, 1.15);
  return Math.round(Number(row.price) * f);
}

export function needsMarketRecheck(vehicle, market) {
  if (!market || market.matchVersion === MARKET_MATCH_VERSION) return false;
  const identity = vehicleIdentity(vehicle || {});
  return identity.key === "opel corsa" || (identity.brand === "mini" && Boolean(identity.variant));
}

export function listingKey(value) {
  if (!listingSource(value)) return "";
  const url = new URL(value);
  if (url.username || url.password || url.port) return "";
  const path = url.pathname;
  if (/\.mobile\.de$|^mobile\.de$/.test(url.hostname)) {
    const id = url.searchParams.get("id");
    return /details(?:\.html)?$/.test(path) && /^\d+$/.test(id || "") ? `mobile:${id}` : "";
  }
  if (/(^|\.)kleinanzeigen\.de$/.test(url.hostname)) {
    const id = path.match(/\/s-anzeige\/.+\/(\d+)-\d+-\d+\/?$/)?.[1];
    return id ? `ka:${id}` : "";
  }
  if (!/(^|\.)autoscout24\.de$/.test(url.hostname)) return "";
  const id = path.match(/\/angebote\/.+?([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\/?$/i)?.[1];
  return id ? `as:${id.toLowerCase()}` : "";
}

const valid = (value, min, max) => value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;
const unsafeTitle = /\b(?:motorschaden|getriebeschaden|motor\s+(?:läuft\s+unrund|ruckelt|stottert)|streif[- ]?sch(?:aden|äden)|unfallwagen|unfallfahrzeug|unfallschaden|bastler(?:fahrzeug)?|nicht fahrbereit|defekt|export|leasingrate|nettopreis)\b/i;

export function rankComparables(vehicle, rows) {
  const subject = vehicleIdentity(vehicle);
  const subjectKey = listingKey(vehicle.url);
  const year = regYear(vehicle.firstRegistration);
  const km = vehicle.mileage;
  const kmTolerance = Math.max(18000, (km ?? 0) * 0.4);
  const asking = Number(vehicle.adPrice) || null;
  // weighting: a car with 50.000 km less is a much weaker comparison than the filter tolerance suggests
  const kmScale = Math.max(12000, (km ?? 0) * 0.15);
  const seen = new Set();
  const fingerprints = new Set();
  const ranked = [];
  for (const row of rows) {
    const key = listingKey(row.url);
    if (!key || key === subjectKey || seen.has(key) || listingEvidence(unsafeTitle, row.title)) continue;
    if (!valid(row.price, 500, 500000) || !valid(row.year, 1950, 2100) || !valid(row.mileage, 0, 800000)) continue;
    const identity = vehicleIdentity(row);
    if (!sameVehicleType(subject, identity)) continue;
    const yearGap = year ? Math.abs(Math.floor(row.year) - Math.floor(year)) : 0;
    const kmGap = km == null ? 0 : Math.abs(row.mileage - km);
    if (yearGap > 2 || kmGap > kmTolerance) continue;
    // the same car on another portal (same year, ~same km and price) is not a comparable
    if (year != null && km != null && asking && Math.floor(row.year) === Math.floor(year) &&
      Math.abs(row.mileage - km) <= Math.max(1500, km * 0.01) && Math.abs(Number(row.price) - asking) <= asking * 0.03) continue;
    const fingerprint = [vehicleText(row.title), Math.floor(row.year), Number(row.mileage), Number(row.price)].join("|");
    if (fingerprints.has(fingerprint)) continue;
    fingerprints.add(fingerprint);
    seen.add(key);

    const knownDrivetrain = [identity.fuel, identity.gearbox, identity.kw].filter(Boolean).length;
    const seller = /händler|dealer/i.test(row.seller || "") ? "Händler" : /privat/i.test(row.seller || "") ? "Privat" : "";
    const price = Number(row.price);
    const score = 1 / (1 + yearGap * 0.65 + kmGap / kmScale + (3 - knownDrivetrain) * 0.12);
    ranked.push({
      key, title: String(row.title || "").slice(0, 120), url: String(row.url).slice(0, 500),
      brand: String(row.brand || "").slice(0, 60), model: String(row.model || "").slice(0, 80), bodyType: String(row.bodyType || "").slice(0, 60),
      source: listingSource(row.url), seller, price, adjPrice: adjustedPrice({ price, year: row.year, mileage: row.mileage }, year, km), year: Number(row.year), mileage: Number(row.mileage),
      fuel: identity.fuel, gearbox: identity.gearbox, kw: identity.kw,
      origin: row.origin, observedAt: row.observedAt || null,
      weight: score * (seller === "Händler" ? 1.25 : seller === "Privat" ? 0.65 : 0.85) * (row.origin === "archive" ? 0.4 : 1),
      close: year != null && km != null && yearGap <= 1 && kmGap <= kmTolerance * 0.7,
      drivetrainMatch: Boolean((subject.fuel && identity.fuel) || (subject.gearbox && identity.gearbox) || (subject.kw && identity.kw)),
    });
  }
  return ranked.sort((a, b) => b.weight - a.weight).slice(0, 60);
}

const priceOf = (row) => row.adjPrice ?? row.price;

function weightedPrice(rows, percentile) {
  const sorted = [...rows].sort((a, b) => priceOf(a) - priceOf(b));
  const target = sorted.reduce((total, row) => total + row.weight, 0) * percentile;
  let total = 0;
  return priceOf(sorted.find((row) => (total += row.weight) >= target) ?? sorted.at(-1));
}

export function evaluateMarket(comps, ownSales = []) {
  const direct = comps.filter((row) => row.origin === "live");
  const candidates = comps.filter((row) => row.origin === "live" || (row.origin === "archive" && direct.length < 5));
  const useSales = candidates.length === 0 && ownSales.length >= 2;
  const rows = useSales ? ownSales.map((row) => ({ price: row.price, weight: row.weight || 1 })) : candidates;
  if (!rows.length) return { market: null, comps };

  // A weighted median resists isolated expensive trims and unusually cheap listings.
  const center = weightedPrice(rows, 0.5);
  const used = rows.length < 5 ? rows : rows.filter((row) => priceOf(row) >= center * 0.6 && priceOf(row) <= center * 1.55);
  const low = weightedPrice(used, 0.2);
  const high = weightedPrice(used, 0.8);
  const median = weightedPrice(used, 0.5);
  const spread = (high - low) / median;
  const live = used.filter((row) => row.origin === "live");
  const close = live.filter((row) => row.close).length;
  const dealers = live.filter((row) => row.seller === "Händler").length;
  const drivetrain = live.filter((row) => row.close && row.drivetrainMatch).length;
  const confidence = close >= 8 && dealers >= 5 && drivetrain >= 5 && spread <= 0.25 ? "high"
    : close >= 4 && dealers >= 2 && spread <= 0.4 ? "medium" : "low";
  // own sale prices are real – asking prices are valued more carefully the weaker the data
  const value = useSales ? median : weightedPrice(used, VALUE_PERCENTILE[confidence]);
  const cautious = value < median;
  const archiveCount = used.filter((row) => row.origin === "archive").length;
  const adjusted = !useSales && used.some((row) => row.adjPrice != null && Math.abs(row.adjPrice - row.price) >= row.price * 0.02);
  const method = (useSales ? "eigene Verkaufspreise" : archiveCount ? "Angebote mit Markthistorie" : "gewichtete Angebotspreise") + (adjusted ? ", auf km und Baujahr umgerechnet" : "") + (cautious ? ", wegen unsicherer Daten vorsichtig bewertet" : "");
  const market = { value, median, low, high, count: used.length, liveCount: live.length, archiveCount, spread, method, confidence, basis: useSales ? "sales" : "asking", matchVersion: MARKET_MATCH_VERSION };
  const selected = new Set(used);
  return { market, comps: comps.map((row) => ({ ...row, outlier: !selected.has(row) })) };
}

export function rankRoadsterAlternatives(vehicle, rows) {
  const identity = vehicleIdentity(vehicle);
  if (identity.brand !== "mini" || identity.variant !== "roadster") return [];
  const model = identity.key.slice("mini ".length);
  return rankComparables({ ...vehicle, name: `MINI ${model} Cabrio`, model, bodyType: "Cabrio" }, rows);
}

export function evaluateListingMarket(vehicle, rows, ownSales) {
  const exact = evaluateMarket(rankComparables(vehicle, rows), ownSales);
  if (exact.market) return exact;
  const related = evaluateMarket(rankRoadsterAlternatives(vehicle, rows));
  if (!(related.market?.count >= 3)) return exact;
  const { market } = related;
  const low = Math.round(market.low * 0.85);
  const high = Math.round(market.high * 1.15);
  return {
    market: {
      ...market,
      low, high, spread: (high - low) / market.value,
      method: "Orientierung anhand MINI Cabrio",
      confidence: "low",
      proxy: true,
    },
    comps: related.comps,
  };
}
