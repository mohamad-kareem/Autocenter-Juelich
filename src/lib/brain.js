// The "Ankauf-Gehirn": applies the saved knowledge (lib/brainSeed.js → database) to a listing.
// Pure JS – used by the server for the analysis and by the page for live recalculation.

import { SEED_COST_WORDS, SEED_DEMAND, SEED_ISSUES, SEED_SETTINGS } from "./brainSeed.js";
import { listingEvidence, regYear } from "./dealCheck.js";
import { MARKET_MATCH_VERSION } from "./dealerMarket.js";
import { normalizeBrand, sameVehicleType, vehicleIdentity } from "./vehicleIdentity.js";

const cache = new Map();
/** case-insensitive regex from the knowledge base; broken patterns never match */
export function rx(pattern) {
  const key = String(pattern || "");
  if (!cache.has(key)) {
    let r = null;
    try {
      r = key ? new RegExp(key, "i") : null;
    } catch {
      r = null;
    }
    cache.set(key, r);
  }
  return cache.get(key);
}

const low = (s) => String(s || "").toLowerCase();
export function brandIn(list = [], brand = "") {
  if (!list?.length) return true;
  return list.some((x) => normalizeBrand(x) === normalizeBrand(brand));
}

/** "Volkswagen Golf 1.4 TSI" → "volkswagen golf" (brand + first model word) */
export function modelKey(name = "", brand = "", model = "") {
  return vehicleIdentity({ name, brand, model }).key;
}

/** the knowledge with all defaults filled in */
export function withDefaults(brain = {}) {
  const settings = { ...SEED_SETTINGS, ...brain.settings };
  return {
    settings: Object.fromEntries(Object.keys(SEED_SETTINGS).map((key) => [key, settings[key]])),
    issues: Array.isArray(brain.issues) ? brain.issues : SEED_ISSUES,
    costWords: Array.isArray(brain.costWords) ? brain.costWords : SEED_COST_WORDS,
    demand: { ...SEED_DEMAND, ...(brain.demand || {}) },
    learned: brain.learned || null,
  };
}

/** "Euro6d-TEMP" | "Euro 5" | "EURO4" → 6 | 5 | 4 */
export function euroNorm(value) {
  const m = String(value || "").match(/euro\s*-?\s*([1-7])/i);
  return m ? Number(m[1]) : null;
}

const kwOf = (power) => {
  const m = String(power || "").match(/(\d+)\s*kW/i);
  return m ? Number(m[1]) : null;
};

/* ------------------------------ weak points ------------------------------ */

/** Known weak points that fit the car → [{ id, text, level, costFrom, costTo, relevant, due, done }] */
export function matchIssues(vehicle = {}, text = "", brain) {
  const b = withDefaults(brain);
  const identity = `${vehicle.name || ""} ${vehicle.model || ""} ${vehicle.bodyType || ""}`.trim();
  const yr = regYear(vehicle.firstRegistration);
  const year = yr ? Math.floor(yr) : null;
  const km = Number(vehicle.mileage) || 0;
  const kw = kwOf(vehicle.power);
  const out = [];
  for (const i of b.issues) {
    if (i.off) continue;
    if (!brandIn(i.brands, vehicle.brand || String(vehicle.name || "").split(" ")[0])) continue;
    if (i.fuel && !i.fuel.split("|").some((fuel) => low(vehicle.fuel).includes(low(fuel)))) continue;
    if (i.gearbox && low(vehicle.gearbox) !== low(i.gearbox)) continue;
    if (i.kwMax && (!kw || kw > i.kwMax)) continue;
    // engine recognised by its power when the title names no engine
    if ((i.kwFrom || i.kwTo) && (!kw || (i.kwFrom && kw < i.kwFrom) || (i.kwTo && kw > i.kwTo))) continue;
    if ((i.yearFrom || i.yearTo) && (!year || (i.yearFrom && year < i.yearFrom) || (i.yearTo && year > i.yearTo))) continue;
    if (i.missingField && vehicle[i.missingField]) continue;
    const r = rx(i.pattern);
    if (!r || !(i.scope === "listing" ? listingEvidence(r, `${identity}\n${text}`) : r.test(identity))) continue;
    const done = Boolean(i.donePattern && listingEvidence(rx(i.donePattern), text));
    const relevant = !done && km >= (Number(i.kmFrom) || 0);
    if (!relevant && !done && i.level === "info") continue;
    out.push({
      id: i.id,
      text: i.text,
      level: i.level || "info",
      costFrom: Number(i.costFrom) || 0,
      costTo: Number(i.costTo) || 0,
      relevant,
      due: Boolean(i.due) && relevant,
      done,
      source: i.source || "",
    });
  }
  const order = { critical: 0, warn: 1, info: 2 };
  return out.sort((a, c) => order[a.level] - order[c.level]);
}

/* ------------------------------ costs ------------------------------ */

/** Expected costs before resale: words in the listing, due weak points, HU. */
export function expectedCosts(vehicle = {}, text = "", issues = [], brain, now = new Date()) {
  const b = withDefaults(brain);
  const t = low(text);
  const out = [];
  const seen = new Set();
  for (const w of b.costWords) {
    if (w.off || seen.has(w.id)) continue;
    const m = listingEvidence(rx(w.pattern), t);
    if (!m) continue;
    seen.add(w.id);
    const cost = Number(w.cost) || 0;
    out.push({ id: w.id, item: w.item, cost, reason: `Inseratsangabe: „${m[0]}“ · kalkulierter Richtwert`, on: true, from: "gehirn" });
  }
  for (const i of issues) {
    if (!i.due) continue;
    out.push({ id: `issue-${i.id}`, item: i.text.split(/[–:]/)[0].trim().slice(0, 60), cost: Math.round((i.costFrom + i.costTo) / 2), reason: i.text, on: true, from: "gehirn" });
  }
  // HU expires within 3 months (and not already counted from the text)
  const tu = String(vehicle.tuevUntil || "");
  const ty = regYear(tu);
  const nowY = now.getFullYear() + now.getMonth() / 12;
  if (!seen.has("hu") && tu !== "neu" && ty != null && ty - nowY < 0.25) {
    out.push({ id: "hu", item: "HU/AU fällig", cost: b.settings.huCost, reason: `HU bis ${tu}`, on: true, from: "gehirn" });
  }
  return out;
}

/* ------------------------------ demand ------------------------------ */

/**
 * Expected standing time (days) and demand level, with the reasons.
 * Learned standing times from own sales replace the estimate when there are enough.
 */
export function demandEstimate(vehicle = {}, text = "", brain, { now = new Date(), price = null } = {}) {
  const b = withDefaults(brain);
  const d = b.demand;
  const s = b.settings;
  const L = b.learned;
  const factors = [];
  let base = Number(s.baseStandDays) || 45;
  if (s.useLearned && L?.standDays?.n >= 5) {
    base = L.standDays.median;
    factors.push({ label: `Ihre normale Standzeit (${L.standDays.n} verkaufte Autos)`, days: 0, base: true });
  }
  let days = base;
  const add = (label, n) => {
    if (!n) return;
    days += n;
    factors.push({ label, days: n });
  };
  const hay = `${vehicle.name || ""} ${vehicle.model || ""} ${vehicle.bodyType || ""}`;
  const brand = vehicle.brand || String(vehicle.name || "").split(" ")[0];

  if (brandIn(d.brands?.high, brand) && d.brands?.high?.length) add(`Marke ${brand} gefragt`, d.brands.highDays);
  else if (d.brands?.low?.length && brandIn(d.brands.low, brand)) add(`Marke ${brand} schwer verkäuflich`, d.brands.lowDays);

  for (const seg of d.segments || []) {
    if (!rx(seg.pattern)?.test(hay)) continue;
    let n = Number(seg.days) || 0;
    if (seg.season) {
      const m = now.getMonth(); // 0 = Jan
      n += m >= 2 && m <= 6 ? -10 : m >= 9 || m <= 0 ? 20 : 0;
    }
    add(seg.label, n);
    break; // one segment
  }
  const yr = regYear(vehicle.firstRegistration);
  const euro = euroNorm(vehicle.emissionClass);
  for (const f of d.fuel || []) {
    if (!low(vehicle.fuel).includes(low(f.fuel))) continue;
    // the Euro norm from the listing decides; without it the year of first registration
    if (f.euroMax != null && euro != null) {
      if (euro > Number(f.euroMax)) continue;
    } else if (f.yearTo && (!yr || yr > f.yearTo + 1)) continue;
    add(euro != null && f.euroMax != null ? `${f.label} (Euro ${euro})` : f.label, Number(f.days) || 0);
    break;
  }
  const color = low(vehicle.color);
  if (color && d.colors?.bad?.some((c) => color.includes(c))) add(`Farbe ${vehicle.color}`, d.colors.badDays);
  const p = Number(price) || null;
  if (p) {
    for (const band of d.price || []) {
      if ((band.from == null || p >= band.from) && (band.to == null || p < band.to)) {
        add(`Preisklasse ${band.label}`, band.days);
        break;
      }
    }
    if (low(vehicle.gearbox) === "automatik" && p >= (d.automaticBonusFromPrice || 15000)) add("Automatik in dieser Preisklasse gefragt", d.automaticDays);
    if (low(vehicle.gearbox) === "schaltgetriebe" && d.manualSlowFromPrice && p >= d.manualSlowFromPrice) add("Schaltgetriebe in dieser Preisklasse weniger gefragt", d.manualDays);
  }
  const age = yr ? now.getFullYear() + now.getMonth() / 12 - yr : null;
  if (age != null && age > (d.ageYearsSlow || 12)) add(`Alter über ${d.ageYearsSlow} Jahre`, d.ageDays);
  if (Number(vehicle.mileage) > (d.kmSlow || 180000)) add(`Über ${new Intl.NumberFormat("de-DE").format(d.kmSlow)} km`, d.kmDays);
  if (vehicle.owners != null && vehicle.owners >= (d.ownersSlow || 4)) add(`${vehicle.owners} Vorbesitzer`, d.ownersDays);

  // Blend small samples with the planning estimate.
  const key = modelKey(vehicle.name, vehicle.brand, vehicle.model);
  const own = s.useLearned ? L?.standByModel?.[key] : null;
  if (own?.n >= 3) {
    const adjustment = Math.round((own.median - days) * (own.n / (own.n + 5)));
    add(`Eigene Verkäufe ${key} (${own.n})`, adjustment);
  }

  days = Math.round(Math.min(180, Math.max(10, days)));
  const level = days <= 35 ? "hoch" : days <= 60 ? "mittel" : "niedrig";
  return { days, level, factors, base };
}

/* ------------------------------ own sales ------------------------------ */

/** Own sales of the same model with similar year / km (real sale prices). */
export function ownSalesFor(vehicle = {}, brain) {
  const { learned, settings } = withDefaults(brain);
  if (!settings.useLearned || !learned?.sales?.length) return [];
  const identity = vehicleIdentity(vehicle);
  const yr = regYear(vehicle.firstRegistration);
  const km = vehicle.mileage;
  if (!yr || km == null) return [];
  const tolerance = Math.max(15000, km * 0.3);
  const cutoff = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  return learned.sales
    .filter((x) => x.date >= cutoff && x.year && x.mileage != null && sameVehicleType(identity, vehicleIdentity(x)))
    .filter((x) => Math.abs(x.year - yr) <= 1.5 && Math.abs(x.mileage - km) <= tolerance)
    .map((x) => ({ ...x, weight: 1 / (1 + Math.abs(x.year - yr) + Math.abs(x.mileage - km) / tolerance) }))
    .sort((a, b) => b.weight - a.weight || b.date.localeCompare(a.date))
    .slice(0, 10);
}

/* ------------------------------ parameters ------------------------------ */

/** Calculation parameters: settings, with learned values where there is enough data. */
export function brainParams(brain) {
  const b = withDefaults(brain);
  const s = b.settings;
  const L = b.learned;
  const p = {
    recon: s.recon,
    transport: s.transport,
    warrantyPct: s.warrantyPct,
    saleDiscountPct: s.saleDiscountPct,
    margin25a: s.margin25a,
    costPerDay: s.costPerDay,
    negotiateRangePct: s.negotiateRangePct,
    calibration: 1,
    minProfit: s.minProfit,
    targetProfit: s.targetProfit,
    minProfitPct: s.minProfitPct,
    targetProfitPct: s.targetProfitPct,
    minProfitFloor: s.minProfitFloor,
    driverHourly: s.driverHourly,
    trainTimeFactor: s.trainTimeFactor,
    trainExtraMin: s.trainExtraMin,
  };
  if (s.useLearned && L) {
    if (L.discount?.n >= 5) p.saleDiscountPct = Math.max(0, Math.min(20, Math.round(L.discount.median * 10) / 10));
    if (L.warranty?.n >= 10) p.warrantyPct = Math.max(1, Math.round(L.warranty.pct * 10) / 10);
    if (L.marketMatchVersion === MARKET_MATCH_VERSION && L.calibration?.n >= 5) p.calibration = Math.min(1.12, Math.max(0.88, L.calibration.ratio));
    if (L.negotiation?.n >= 3) p.typicalNegotiationPct = L.negotiation.median;
  }
  return p;
}
