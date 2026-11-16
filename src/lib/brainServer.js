// Loads, saves and trains the "Ankauf-Gehirn" (server only).
import dbConnect from "@/lib/mongodb";
import DealBrain from "@/app/models/DealBrain";
import Contract from "@/app/models/Contract";
import Vehicle from "@/app/models/Vehicle";
import TradeIn from "@/app/models/TradeIn";
import DealCheck from "@/app/models/DealCheck";
import MarketObservation from "@/app/models/MarketObservation";
import { BRAIN_SEED_VERSION, KNOWLEDGE_VERSION, REMOVED_KNOWLEDGE, SEED_COST_WORDS, SEED_DEMAND, SEED_DEMAND_V2, SEED_ISSUES, SEED_SETTINGS } from "@/lib/brainSeed";
import { modelKey, withDefaults } from "@/lib/brain";
import { regYear, requiredRepairs } from "@/lib/dealCheck";
import { listingKey, MARKET_MATCH_VERSION, needsMarketRecheck } from "@/lib/dealerMarket";

const LEARN_MAX_AGE = 12 * 60 * 60 * 1000; // re-learn twice a day

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const dayDiff = (a, b) => (new Date(b) - new Date(a)) / 86400000;

export function serializeBrain(d) {
  const learned = d?.learned ? { ...d.learned, sales: undefined } : null;
  const { settings, demand } = withDefaults(d || {});
  return {
    seedVersion: d?.seedVersion || BRAIN_SEED_VERSION,
    settings,
    issues: d?.issues || [],
    costWords: d?.costWords || [],
    demand,
    learned,
    learnedAt: d?.learnedAt ? new Date(d.learnedAt).toISOString() : "",
    updatedBy: d?.updatedBy || "",
    updatedAt: d?.updatedAt ? new Date(d.updatedAt).toISOString() : "",
  };
}

const freshKnowledge = () => ({
  seedVersion: BRAIN_SEED_VERSION,
  knowledgeVersion: KNOWLEDGE_VERSION,
  settings: SEED_SETTINGS,
  issues: SEED_ISSUES,
  costWords: SEED_COST_WORDS,
  demand: SEED_DEMAND,
  learned: null,
  learnedAt: null,
  updatedBy: "",
});

const byId = (list = []) => new Set(list.map((x) => String(x?.id || "")));
const blank = (v) => v == null || (Array.isArray(v) && !v.length);

/**
 * New delivered knowledge → the saved brain, without touching what was edited:
 * weak points and cost words are added when their id is missing,
 * demand rules are added or filled only where the saved brain still has the old (empty) default.
 */
export function mergeKnowledge(doc = {}) {
  // only what was delivered after the saved version – rules deleted on purpose stay deleted
  const from = Number(doc.knowledgeVersion) || 2;
  const fresh = (x) => (Number(x.since) || 0) > from;
  const issues = Array.isArray(doc.issues) ? doc.issues : [];
  const removedWords = new Set(REMOVED_KNOWLEDGE.costWords || []);
  const costWords = (Array.isArray(doc.costWords) ? doc.costWords : []).filter((x) => !removedWords.has(String(x?.id || "")));
  const haveIssues = byId(issues);
  const haveWords = byId(costWords);
  const d = doc.demand && typeof doc.demand === "object" ? { ...doc.demand } : {};
  const seed = SEED_DEMAND;
  const brands = { ...(d.brands || {}) };
  if (blank(brands.high) && blank(brands.low)) {
    brands.high = seed.brands.high;
    brands.low = seed.brands.low;
  }
  if (brands.highDays == null || brands.highDays === SEED_DEMAND_V2.brandsHighDays) brands.highDays = seed.brands.highDays;
  if (brands.lowDays == null || brands.lowDays === SEED_DEMAND_V2.brandsLowDays) brands.lowDays = seed.brands.lowDays;
  const colors = { ...(d.colors || {}) };
  if (blank(colors.bad)) colors.bad = seed.colors.bad;
  if (colors.badDays == null || colors.badDays === SEED_DEMAND_V2.colorsBadDays) colors.badDays = seed.colors.badDays;
  const segments = Array.isArray(d.segments) ? d.segments : [];
  const segIds = byId(segments);
  // new classes go before the general ones of the old delivery: the first match counts
  const newSegments = seed.segments.filter((x) => fresh(x) && !segIds.has(x.id));
  const fuel = Array.isArray(d.fuel) ? d.fuel : [];
  const fuelIds = byId(fuel);
  const demand = {
    ...seed,
    ...d,
    brands,
    colors,
    segments: [...segments, ...newSegments],
    fuel: [...fuel, ...seed.fuel.filter((x) => fresh(x) && !fuelIds.has(x.id))],
    automaticDays: d.automaticDays == null || d.automaticDays === SEED_DEMAND_V2.automaticDays ? seed.automaticDays : d.automaticDays,
  };
  return {
    issues: [...issues, ...SEED_ISSUES.filter((x) => fresh(x) && !haveIssues.has(x.id))],
    costWords: [...costWords, ...SEED_COST_WORDS.filter((x) => fresh(x) && !haveWords.has(x.id))],
    demand,
    knowledgeVersion: KNOWLEDGE_VERSION,
  };
}

/** Replace legacy knowledge once, before either analysis or the editor reads it. */
export async function loadBrain({ learn = true } = {}) {
  await dbConnect();
  let doc = await DealBrain.findById("main").lean();
  if (!doc) {
    doc = await DealBrain.findOneAndUpdate({ _id: "main" }, { $setOnInsert: freshKnowledge() }, { upsert: true, new: true }).lean();
  }
  if ((doc.seedVersion || 0) < BRAIN_SEED_VERSION) {
    doc = await DealBrain.findOneAndUpdate(
      { _id: "main", $or: [{ seedVersion: { $lt: BRAIN_SEED_VERSION } }, { seedVersion: null }] },
      { $set: freshKnowledge() },
      { new: true },
    ).lean() || await DealBrain.findById("main").lean();
  }
  if ((doc.knowledgeVersion || 0) < KNOWLEDGE_VERSION) {
    doc = await DealBrain.findOneAndUpdate(
      { _id: "main", $or: [{ knowledgeVersion: { $lt: KNOWLEDGE_VERSION } }, { knowledgeVersion: null }] },
      { $set: mergeKnowledge(doc) },
      { new: true },
    ).lean() || await DealBrain.findById("main").lean();
  }
  if (learn && (!doc.learnedAt || doc.learned?.marketMatchVersion !== MARKET_MATCH_VERSION || Date.now() - new Date(doc.learnedAt) > LEARN_MAX_AGE)) {
    try {
      doc = await refreshLearning();
    } catch (err) {
      console.error("BRAIN_LEARN_ERROR:", err?.message);
    }
  }
  return doc;
}

const keyOf = (name, brand = "", model = "") => modelKey(name, brand, model);

/**
 * Learns from the own business:
 *  sales        – real sale prices of own contracts (comparables with the highest weight)
 *  standDays    – days from "im Bestand seit" to sale, overall and per model
 *  discount     – how much below the asking price cars were really sold
 *  warranty     – Reklamationskosten in % of the sale price
 *  margins      – purchase price (Ankauf) vs. sale price
 *  calibration  – real sale price ÷ the Ankauf-Check's predicted sale price
 */
export async function learnFromData() {
  const since = new Date(Date.now() - 3 * 365 * 86400000).toISOString().slice(0, 10);
  const [contracts, vehicles, tradeIns, checks, observationCount, checkCount] = await Promise.all([
    Contract.find({ status: "active", date: { $gte: since }, total: { $gt: 0 } })
      .select("number date total vehicle vehicleId").sort({ date: -1, _id: -1 })
      .lean(),
    Vehicle.find({ "sale.soldAt": { $gte: since } })
      .select("name price inStockSince sale claims")
      .lean(),
    TradeIn.find({ status: "bought", offerPrice: { $gt: 0 }, vin: { $gt: "" } })
      .select("vin offerPrice sourceUrl confirmedAt handledAt")
      .lean(),
    DealCheck.find({ "purchase.price": { $gt: 0 }, "purchase.date": { $gte: since } })
      .select("url vehicle brainVersion predictedSaleBase purchase createdAt risks market").sort({ createdAt: -1 })
      .lean(),
    MarketObservation.countDocuments({ observedAt: { $gte: new Date(Date.now() - 180 * 86400000) } }),
    DealCheck.countDocuments({}),
  ]);

  // real sale prices
  const sales = contracts
    .map((c) => ({
      key: keyOf(c.vehicle?.name),
      name: c.vehicle?.name || "",
      year: regYear(c.vehicle?.firstRegistration),
      fr: String(c.vehicle?.firstRegistration || ""),
      mileage: c.vehicle?.mileage ?? null,
      fuel: c.vehicle?.fuel || "",
      gearbox: c.vehicle?.gearbox || "",
      power: c.vehicle?.power || "",
      price: c.total,
      date: c.date,
      vin: String(c.vehicle?.vin || "").replace(/\s+/g, "").toUpperCase(),
      number: c.number || "",
    }))
    .filter((x) => x.key);
  const seenSales = new Set();
  const saleSamples = sales.filter((sale) => {
    const key = sale.vin ? `${sale.vin}:${sale.date}` : sale.number;
    if (!key) return true;
    if (seenSales.has(key)) return false;
    seenSales.add(key);
    return true;
  });

  // standing times
  const stand = [];
  const byModel = {};
  for (const v of vehicles) {
    if (!v.inStockSince || !v.sale?.soldAt) continue;
    const d = dayDiff(v.inStockSince, v.sale.soldAt);
    if (!(d >= 0 && d < 720)) continue;
    stand.push(d);
    const k = keyOf(v.name);
    if (k) (byModel[k] ||= []).push(d);
  }
  const standByModel = {};
  for (const [k, list] of Object.entries(byModel)) standByModel[k] = { n: list.length, median: Math.round(median(list)) };

  // real discount: asking price of the car vs. contract total
  const totalByContract = new Map(contracts.map((c) => [String(c._id), c.total]));
  const totalByVehicle = new Map(contracts.filter((c) => c.vehicleId).reverse().map((c) => [String(c.vehicleId), c.total]));
  const discounts = [];
  for (const v of vehicles) {
    const total = totalByContract.get(String(v.sale?.contractId)) || totalByVehicle.get(String(v._id));
    if (!v.price || !total || total > v.price || total < v.price * 0.65) continue;
    discounts.push(((v.price - total) / v.price) * 100);
  }

  // warranty: claim costs of sold cars vs. their sale price
  let claimCost = 0;
  let saleSum = 0;
  let soldN = 0;
  const matureBefore = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
  for (const v of vehicles) {
    const total = totalByContract.get(String(v.sale?.contractId)) || totalByVehicle.get(String(v._id));
    if (!total || v.sale.soldAt > matureBefore) continue;
    soldN += 1;
    saleSum += total;
    claimCost += (v.claims || []).reduce((s, c) => s + (c.date >= v.sale.soldAt ? Math.max(0, Number(c.cost) || 0) : 0), 0);
  }

  // margins: purchase price vs. sale price – from checks marked "gekauft" and from Ankauf entries (same FIN)
  const salesByVin = new Map();
  for (const sale of saleSamples) {
    if (!sale.vin) continue;
    const sameVin = salesByVin.get(sale.vin) || [];
    sameVin.push(sale);
    salesByVin.set(sale.vin, sameVin);
  }
  const vinByUrl = new Map(tradeIns.map((t) => [listingKey(t.sourceUrl), String(t.vin).toUpperCase()]).filter(([key]) => key));
  const vinOf = (c) => String(c.purchase?.vin || c.vehicle?.vin || "").replace(/\s+/g, "").toUpperCase() || vinByUrl.get(listingKey(c.url)) || "";
  const uniquePurchases = new Set();
  const bought = checks.filter((check) => {
    const key = vinOf(check) || listingKey(check.url) || String(check._id);
    if (uniquePurchases.has(key)) return false;
    uniquePurchases.add(key);
    return true;
  });
  const soldOf = (c, exact = false) => {
    if (c.purchase?.soldPrice > 0 && c.purchase.soldDate >= c.purchase.date) return c.purchase.soldPrice;
    const vin = vinOf(c);
    if (vin) return salesByVin.get(vin)?.findLast((sale) => sale.date >= c.purchase.date)?.price || null;
    return exact ? null : matchSale(c, saleSamples)?.price || null;
  };
  const marginByVin = new Map();
  const margins = [];
  for (const c of bought) {
    const sold = soldOf(c);
    if (!sold) continue;
    margins.push(sold - c.purchase.price);
    const vin = vinOf(c);
    if (vin) marginByVin.set(vin, true);
  }
  for (const t of tradeIns) {
    const vin = String(t.vin).toUpperCase();
    const boughtOn = (t.confirmedAt || t.handledAt)?.toISOString().slice(0, 10);
    const sell = boughtOn && salesByVin.get(vin)?.findLast((sale) => sale.date >= boughtOn);
    if (sell && !marginByVin.has(vin)) {
      margins.push(sell.price - t.offerPrice);
      marginByVin.set(vin, true);
    }
  }

  // calibration: real sale price ÷ the check's predicted sale price
  const ratios = bought
    .filter((c) => c.brainVersion === BRAIN_SEED_VERSION && c.predictedSaleBase > 0 &&
      c.createdAt && c.createdAt.toISOString().slice(0, 10) <= c.purchase.date &&
      !requiredRepairs(c.risks).length && !needsMarketRecheck(c.vehicle, c.market) &&
      // only checks valued with the current market method (km/year-adjusted prices since version 5)
      c.market?.matchVersion === MARKET_MATCH_VERSION)
    .map((c) => {
      const real = soldOf(c, true);
      return real ? real / c.predictedSaleBase : null;
    })
    .filter((r) => r && r > 0.5 && r < 1.5);

  // negotiation: how far below the asking price the cars were really bought
  const negotiation = bought
    .filter((c) => c.vehicle?.adPrice > 0 && c.purchase.price <= c.vehicle.adPrice * 1.05)
    .map((c) => ((c.vehicle.adPrice - c.purchase.price) / c.vehicle.adPrice) * 100);

  return {
    marketMatchVersion: MARKET_MATCH_VERSION,
    sales: saleSamples.slice(0, 5000).map(({ vin, ...x }) => x),
    salesCount: saleSamples.length,
    standDays: stand.length ? { n: stand.length, median: Math.round(median(stand)) } : null,
    standByModel,
    discount: discounts.length ? { n: discounts.length, median: Math.round(median(discounts) * 10) / 10 } : null,
    warranty: soldN ? { n: soldN, pct: saleSum ? (claimCost / saleSum) * 100 : 0, perCar: Math.round(claimCost / soldN) } : null,
    margins: margins.length ? { n: margins.length, median: Math.round(median(margins)) } : null,
    calibration: ratios.length ? { n: ratios.length, ratio: Math.round(median(ratios) * 1000) / 1000 } : null,
    negotiation: negotiation.length ? { n: negotiation.length, median: Math.round(median(negotiation) * 10) / 10 } : null,
    bought: bought.length,
    boughtSold: bought.filter((c) => soldOf(c)).length,
    checks: checkCount,
    observationCount,
  };
}

/**
 * The Kaufvertrag of a bought car when no FIN is known: same model, same first registration,
 * a few km more than in the listing, sold after the purchase. Only a single clear match counts.
 */
export function matchSale(check, sales) {
  const p = check?.purchase;
  if (!p?.price || !p.date) return null;
  const v = check.vehicle || {};
  const key = keyOf(v.name, v.brand, v.model);
  const yr = regYear(v.firstRegistration);
  const km = Number(v.mileage) || null;
  if (!key || !yr || !km || !Number.isFinite(new Date(p.date).getTime())) return null;
  const until = new Date(new Date(p.date).getTime() + 365 * 86400000).toISOString().slice(0, 10);
  const hits = sales.filter(
    (s) =>
      s.key === key &&
      s.date >= p.date &&
      s.date <= until &&
      s.year &&
      Math.floor(s.year) === Math.floor(yr) &&
      // same month – or only the year is known on one side
      (Math.abs(s.year - yr) < 0.05 || !/\//.test(s.fr || "") || !/\//.test(String(v.firstRegistration || ""))) &&
      s.mileage != null && s.mileage >= km - 1000 && s.mileage <= km + 8000,
  );
  return hits.length === 1 ? hits[0] : null;
}

/** For the page: the sale found for a bought check (FIN or automatic match) */
export async function findSaleForCheck(check) {
  const p = check?.purchase;
  if (!p?.price || p.soldPrice) return null;
  await dbConnect();
  const vin = String(p.vin || check.vehicle?.vin || "").toUpperCase();
  if (vin) {
    const c = await Contract.findOne({ status: "active", "vehicle.vin": vin, date: { $gte: p.date || "" } }).select("number total date").lean();
    if (c) return { price: c.total, date: c.date, number: c.number || "", via: "FIN" };
  }
  const contracts = await Contract.find({ status: "active", date: { $gte: p.date || "" }, total: { $gt: 0 } })
    .select("number total date vehicle")
    .limit(500)
    .lean();
  const sales = contracts.map((c) => ({
    key: keyOf(c.vehicle?.name),
    year: regYear(c.vehicle?.firstRegistration),
    fr: String(c.vehicle?.firstRegistration || ""),
    mileage: Number(c.vehicle?.mileage) || null,
    price: c.total,
    date: c.date,
    number: c.number || "",
  }));
  const m = matchSale(check, sales);
  return m ? { price: m.price, date: m.date, number: m.number, via: "Modell, Erstzulassung und km" } : null;
}

const SECTIONS = ["settings", "issues", "costWords", "demand"];

/** Saves one part of the brain (admin). */
export async function saveBrainSection(section, value, user) {
  if (!SECTIONS.includes(section)) throw new Error("Unbekannter Bereich.");
  await loadBrain({ learn: false });
  let v = value;
  if (section === "settings") {
    v = {};
    for (const [k, def] of Object.entries(SEED_SETTINGS)) {
      const x = value?.[k];
      v[k] = typeof def === "boolean" ? Boolean(x) : Number.isFinite(Number(x)) ? Number(x) : def;
    }
  } else if (section === "issues" || section === "costWords") {
    if (!Array.isArray(value)) throw new Error("Liste erwartet.");
    v = value.slice(0, 500).map((x, i) => ({ ...x, id: String(x?.id || `eigen-${Date.now()}-${i}`).slice(0, 60) }));
  } else if (section === "demand") {
    if (!value || typeof value !== "object") throw new Error("Objekt erwartet.");
  }
  await DealBrain.updateOne({ _id: "main" }, { $set: { [section]: v, updatedBy: user?.name || user?.email || "" } });
  return serializeBrain(await DealBrain.findById("main").lean());
}

/** Back to the delivered knowledge for one part. */
export async function resetBrainSection(section, user) {
  const seed = { settings: SEED_SETTINGS, issues: SEED_ISSUES, costWords: SEED_COST_WORDS, demand: SEED_DEMAND }[section];
  if (!seed) throw new Error("Unbekannter Bereich.");
  await loadBrain({ learn: false });
  await DealBrain.updateOne({ _id: "main" }, { $set: { [section]: seed, updatedBy: user?.name || user?.email || "" } });
  return serializeBrain(await DealBrain.findById("main").lean());
}

export async function relearn() {
  await loadBrain({ learn: false });
  return serializeBrain(await refreshLearning());
}

async function refreshLearning() {
  const learnedAt = new Date();
  const learned = await learnFromData();
  return await DealBrain.findOneAndUpdate(
    { _id: "main", seedVersion: BRAIN_SEED_VERSION, $or: [{ learnedAt: null }, { learnedAt: { $lt: learnedAt } }] },
    { $set: { learned, learnedAt } },
    { new: true },
  ).lean() || DealBrain.findById("main").lean();
}
