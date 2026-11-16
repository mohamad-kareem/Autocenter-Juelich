import assert from "node:assert/strict";
import { test } from "node:test";
import { brainParams, expectedCosts, matchIssues, modelKey, ownSalesFor, withDefaults } from "../src/lib/brain.js";
import { calculate, riskChecks, vehicleAge } from "../src/lib/dealCheck.js";
import { evaluateListingMarket, evaluateMarket, listingKey, rankComparables } from "../src/lib/dealerMarket.js";
import { serializeCheck } from "../src/lib/dealCheckAi.js";
import { SEED_COST_WORDS, SEED_ISSUES, SEED_SETTINGS } from "../src/lib/brainSeed.js";
import { listingCardDetails, parseListingHtml, parseListingText } from "../src/lib/listingParser.js";

const car = {
  name: "Volkswagen Golf VIII 2.0 TDI", brand: "VW", model: "Golf",
  firstRegistration: "06/2021", mileage: 80000, gearbox: "Schaltgetriebe",
  fuel: "Diesel", power: "110 kW", adPrice: 9000,
  url: "https://suchen.mobile.de/fahrzeuge/details.html?id=10",
};

const offer = (id, fields = {}) => ({
  title: car.name, url: `https://suchen.mobile.de/fahrzeuge/details.html?id=${id}`,
  price: 14500, mileage: 80000, year: 2021, kw: 110, fuel: "Diesel",
  seller: "Händler", gearbox: "Schaltgetriebe", origin: "live", ...fields,
});

test("vehicle card reads labelled facts from pasted ads and derives yearly mileage from registration", () => {
  const vehicle = parseListingText(`Opel Corsa E Automatik
Erstzulassung: 11/2019
Kilometerstand: 49.000 km
TÜV / HU: 09/2027
Steuertrieb: Steuerkette
Scheckheft: Unvollständig
Zustand: Gebraucht
Verkäufer: Privat
Standort: 85259 Wiedenzhausen
Online seit: 07.11.2026`);
  assert.equal(vehicle.tuevUntil, "09/2027");
  assert.equal(vehicle.mileage / vehicleAge(vehicle.firstRegistration, new Date(2026, 10, 9)), 7000);
  assert.deepEqual(listingCardDetails(vehicle), {
    timingDrive: "Steuerkette", serviceHistory: "Unvollständig", condition: "Gebraucht",
    seller: "Privat", location: "85259 Wiedenzhausen", listedSince: "2026-11-07", savedCount: null,
  });
  assert.equal(vehicleAge(""), null);
});

test("vehicle card uses the ad date rather than seller tenure and fills missing saved maintenance details", () => {
  const vehicle = parseListingHtml(`<h1>Volkswagen Golf</h1>
<div id="viewad-extra-info"><div><span>07.11.2026</span><span>120</span></div></div>
<li>Scheckheftgepflegt</li><div>Privater Nutzer Aktiv seit 28.11.2017</div>`,
  "https://www.kleinanzeigen.de/s-anzeige/volkswagen-golf/12345-216-1234");
  assert.equal(vehicle.listedSince, "2026-11-07");
  assert.equal(vehicle.savedCount, null);
  assert.equal(vehicle.seller, "Privat");
  assert.equal(vehicle.serviceHistory, "Scheckheftgepflegt");
  const saved = listingCardDetails({ name: "Volkswagen Golf" }, "Zahnriemen bei 90.000 km gewechselt. Kein Scheckheft.");
  assert.equal(saved.timingDrive, "Zahnriemen");
  assert.equal(saved.serviceHistory, "Kein Scheckheft");
  assert.equal(listingCardDetails({}, "Scheckheftgepflegt: Nein").serviceHistory, "Nicht scheckheftgepflegt");
  const unknown = listingCardDetails({}, "Zahnriemen oder Steuerkette?\nAktiv seit 28.11.2017\nOnline seit: 31.02.2026");
  assert.equal(unknown.timingDrive, "");
  assert.equal(unknown.listedSince, "");
});

test("Kleinanzeigen posting dates and bookmark counts work without the classic ad metadata block", () => {
  const url = "https://www.kleinanzeigen.de/s-anzeige/opel-corsa/12345-216-1234";
  const vehicle = parseListingHtml(`<h1>Opel Corsa</h1>
<div>85259 Bayern - Wiedenzhausen</div><time>07.11.2026</time>
<div>800 Aufrufe</div><div>1.203 &times; gemerkt</div>
<h2>Beschreibung</h2><div>Privater Nutzer Aktiv seit 28.11.2017</div>`, url);
  assert.equal(vehicle.listedSince, "2026-11-07");
  assert.equal(vehicle.savedCount, 1203);

  const pasted = parseListingText("Opel Corsa\n85259 Bayern - Wiedenzhausen\n07.11.2026\nGemerkt: 0", url);
  assert.equal(pasted.listedSince, "2026-11-07");
  assert.equal(pasted.savedCount, 0);

  const timestamped = parseListingHtml(`<meta property="article:published_time" content="2026-11-08T23:05:00Z">
<h1>Opel Corsa</h1><h2>Beschreibung</h2><div>70 mal gemerkt</div>`, url);
  assert.equal(timestamped.listedSince, "2026-11-09");
  assert.equal(timestamped.savedCount, null);

  const saved = listingCardDetails({ source: "Kleinanzeigen" },
    "85259 Bayern - Wiedenzhausen\nHeute, 00:05\n*** 12 Accounts haben sich diese Anzeige gemerkt ***",
    "2026-11-08T23:15:00.000Z");
  assert.equal(saved.listedSince, "2026-11-09");
  assert.equal(saved.savedCount, 12);
  assert.equal(listingCardDetails({}, "Online seit gestern, 17:25", "2026-11-08T23:15:00.000Z").listedSince, "2026-11-08");
  assert.equal(listingCardDetails({}, "Über 20 mal gemerkt\n120 Aufrufe").savedCount, null);
});

test("fresh rules compile and disclosed repairs are separated from denials and history", () => {
  for (const rule of [...SEED_COST_WORDS, ...SEED_ISSUES]) assert.doesNotThrow(() => new RegExp(rule.pattern, "i"));
  const description = "Kein Ölverlust. Kein Motorschaden. Steuerkette erneuert. Auspuff neu. Bremsen müssen hinten erneuert werden. Klima kühlt nicht.";
  assert.deepEqual(expectedCosts(car, description).map((row) => row.id), ["brakes", "ac"]);
  const risks = riskChecks({ ...car, condition: "Unbeschädigt" }, description);
  assert.equal(risks.some((risk) => risk.level === "critical" || risk.text.includes("Ölverlust")), false);
  assert.equal(riskChecks(car, "Kein Ölverlust, aber Motor defekt.")[0].level, "critical");
  assert.ok(riskChecks(car, "Unfallschaden wurde fachgerecht repariert.").some((risk) => risk.text.includes("Vorschaden")));
  assert.equal(expectedCosts(car, "Ohne TÜV.")[0].id, "hu");
  assert.equal(expectedCosts({ ...car, tuevUntil: "2027-01" }, "", [], {}, new Date("2026-11-15"))[0].id, "hu");
});

test("inspection points distinguish the vehicle identity from text mentioning another engine", () => {
  const peugeot = { name: "Peugeot 208 1.2 PureTech", brand: "Peugeot", fuel: "Benzin" };
  assert.ok(matchIssues(peugeot).find((issue) => issue.id === "puretech-check")?.source);
  assert.ok(!matchIssues({ ...peugeot, name: "Peugeot 208 HDi", fuel: "Diesel" }, "Vorgänger war ein PureTech").some((i) => i.id === "puretech-check"));
  assert.ok(matchIssues({ name: "VW ID.3", fuel: "Elektro" }).some((i) => i.id === "ev-battery"));
});

test("valuation excludes the subject, duplicates, mismatched generations, drivetrains and variants", () => {
  const comps = rankComparables(car, [
    offer(10), offer(11), offer(11, { url: offer(11).url + "&ref=search" }),
    offer(12, { title: "VW Golf VII" }), offer(13, { title: "VW Golf VIII Variant" }),
    offer(14, { fuel: "Benzin" }), offer(15, { gearbox: "Automatik" }),
    offer(16, { mileage: null }), offer(17, { title: "VW Polo" }),
    offer(18, { title: "VW Golf VIII Motorschaden" }),
  ]);
  assert.deepEqual(comps.map((row) => row.key), ["mobile:11"]);
  assert.equal(listingKey("https://www.mobile.de/fahrzeuge/suche"), "");
  assert.notEqual(modelKey("Mazda CX-5"), modelKey("Mazda CX-30"));
  assert.notEqual(modelKey("Volkswagen T-Roc"), modelKey("Volkswagen T-Cross"));
});

const corsa = {
  name: "Opel Corsa E Automatik 90PS gute Ausstattung mit Streifschaden",
  brand: "Opel", model: "Corsa", firstRegistration: "05/2019", mileage: 50039,
  fuel: "Benzin", gearbox: "Automatik", power: "66 kW (90 PS)", adPrice: 6200,
};
const corsaOffer = (id, title, fields = {}) => offer(id, {
  title, year: 2019, mileage: 52000, kw: 66, fuel: "Benzin", gearbox: "Automatik", ...fields,
});
const corsaComps = [
  corsaOffer(61, "Opel Corsa E ON Automatik", { year: 2018, price: 10950 }),
  corsaOffer(62, "Opel Corsa 1.4 Autom. Kamera", { gearbox: "", price: 11990 }),
  corsaOffer(63, "Opel Corsa F Elegance Automatik", { year: 2020, kw: 74 }),
  corsaOffer(64, "Opel Corsa 1.2 Direct Inj Turbo 74kW Elegance Auto", { kw: 74 }),
  corsaOffer(65, "Opel Corsa 1.4 Halb-Automatik Edition", { year: 2018 }),
  corsaOffer(66, "Opel Corsa E Automatik - MOTOR LÄUFT UNRUND"),
  corsaOffer(67, "Opel Corsa GS Line Automatik", { year: 2020, kw: null }),
  corsaOffer(68, "Opel Corsa E 1.4 Automatik mit Streifschaden"),
  corsaOffer(69, "Opel Corsa E 1.4 Edition", { gearbox: "" }),
];

test("Corsa E valuation uses intact automatics from the same generation", () => {
  const { market, comps } = evaluateListingMarket(corsa, corsaComps);
  assert.deepEqual(comps.map((row) => row.key).sort(), ["mobile:61", "mobile:62"]);
  assert.equal(market.count, 2);
  assert.equal(market.confidence, "low");
  assert.equal(evaluateListingMarket(corsa, corsaComps.slice(2)).market, null);
});

test("unpriced scrape damage blocks profit and purchase limits in new and saved Corsa checks", () => {
  const oldMarket = { value: 12650, confidence: "high", basis: "asking", matchVersion: 3 };
  const risks = riskChecks(corsa, "", { marketValue: oldMarket });
  assert.ok(risks.some((risk) => risk.quoteRequired));
  assert.ok(!risks.some(({ text }) => text.startsWith("Preis über ")));
  const calc = calculate({ vehicle: corsa, market: oldMarket, risks });
  assert.equal(calc.verdict, "review");
  assert.equal(calc.profit, undefined);
  assert.equal(calc.buyLimit, undefined);
  assert.equal(calculate({ vehicle: corsa, market: oldMarket }).profit, undefined);
  assert.ok(!riskChecks({ ...corsa, name: "Opel Corsa E Automatik" }, "Kein Streifschaden.").some((risk) => risk.quoteRequired));

  const saved = serializeCheck({
    _id: "corsa-check", vehicle: corsa, comps: corsaComps, market: oldMarket,
    risks: [{ level: "critical", text: "Preis über 30 % unter Marktwert – Schaden oder Betrug möglich, genau prüfen" }],
    profit: 3898,
  });
  assert.equal(saved.market.count, 2);
  assert.equal(saved.verdict, "review");
  assert.equal(saved.profit, null);
  assert.ok(saved.risks.some((risk) => risk.quoteRequired));
  assert.ok(!saved.risks.some(({ text }) => text.startsWith("Preis über ")));
});

test("purchase limits are capped at the asking price and preserve lower negotiation targets", () => {
  const vehicle = { ...corsa, name: "Opel Corsa E Automatik 90PS" };
  const market = { value: 12650, low: 11850, confidence: "medium", basis: "asking" };
  const calc = calculate({ vehicle, market });
  assert.equal(calc.buyLimit, 6200);
  assert.equal(calc.buyTarget, 6200);
  assert.equal(calc.buyLimitSafe, 6200);
  assert.ok(calc.breakEven > calc.buyLimit);
  assert.ok(calculate({ vehicle: { ...vehicle, adPrice: null }, market }).buyLimit > 6200);
  assert.ok(calculate({ vehicle, market: { ...market, value: 10000, low: 9300 } }).buyTarget < 6200);
});

test("research-only results never set the price, and archives remain provisional", () => {
  const research = offer(20, { price: 80000, origin: "research" });
  assert.equal(evaluateMarket(rankComparables(car, [research])).market, null);
  const history = offer(21, { origin: "archive" });
  const { market, comps } = evaluateMarket(rankComparables(car, [research, history]));
  assert.equal(market.value, history.price);
  assert.equal(market.confidence, "low");
  assert.ok(comps.find((row) => row.origin === "research").outlier);
  assert.equal(calculate({ vehicle: car, market }).verdict, "review");
});

test("downside scenario and serious risks prevent an automatic buy decision", () => {
  const market = { value: 16000, low: 11000, confidence: "medium", basis: "asking" };
  const calc = calculate({ vehicle: { ...car, adPrice: 10000 }, market });
  assert.ok(calc.profit > 0);
  assert.ok(calc.profitLow < 0);
  assert.ok(calc.conservativeBreakEven < calc.breakEven);
  assert.equal(calc.verdict, "review");
  const risky = calculate({ vehicle: { ...car, adPrice: null }, market, risks: [{ level: "critical", text: "Papiere fehlen" }] });
  assert.equal(risky.verdict, "review");
});

test("pickup wages include 90 minutes on site and ignore saved mileage charges", () => {
  const legacyRates = { trainCostPerKm: 0.2, fuelCostPerKm: 0.15 };
  const brain = { settings: { ...legacyRates, driverHourly: 20 } };
  assert.deepEqual(withDefaults(brain).settings, { ...SEED_SETTINGS, driverHourly: 20 });

  const params = brainParams(brain);
  const market = { value: 16000, low: 14000, basis: "asking", confidence: "medium" };
  const input = { vehicle: car, market, travel: { minutes: 60, km: 120 }, params };
  const calc = calculate(input);
  assert.equal(calc.driver.hours, 4.5);
  assert.equal(calc.costs.transport, 90);
  assert.equal(calculate({ ...input, travel: { minutes: 60 } }).costs.transport, 90);

  const legacyCheck = { ...input, _id: "legacy-check", params: { ...params, ...legacyRates } };
  assert.deepEqual(calculate(legacyCheck), calc);
  const saved = serializeCheck(legacyCheck);
  assert.deepEqual(saved.params, params);
  assert.equal(saved.profit, calc.profit);
});

test("recent confirmed sales can provide an estimate without a second sales discount", () => {
  const date = new Date().toISOString().slice(0, 10);
  const row = { name: car.name, date, year: 2021, mileage: 78000, price: 14000, fuel: "Diesel", gearbox: car.gearbox };
  const learned = { sales: [row, { ...row, mileage: 81000 }, { ...row, date: "2020-01-01" }, { ...row, fuel: "Benzin" }] };
  const ownSales = ownSalesFor(car, { learned });
  assert.equal(ownSales.length, 2);
  assert.deepEqual(ownSalesFor(car, { learned, settings: { useLearned: false } }), []);
  const { market } = evaluateMarket([], ownSales);
  assert.equal(market.basis, "sales");
  assert.equal(calculate({ vehicle: car, market, ownSales }).sale, 14000);
});

const roadster = {
  name: "MINI Roadster Cooper S Automatik Leder Motorschaden",
  brand: "MINI", model: "Cooper S", bodyType: "Cabrio/Roadster",
  firstRegistration: "05/2012", mileage: 149654, power: "135 kW",
  gearbox: "Automatik", fuel: "Benzin", adPrice: 3900,
};
const intactMarket = { value: 8990, low: 7990, high: 10750, confidence: "low", basis: "asking" };
const miniOffer = (id, title) => offer(id, { title, kw: 135, fuel: "Benzin", gearbox: "Automatik", year: 2012, mileage: 145000 });

test("a MINI Cooper S Roadster matches Roadster variants and never uses Cabrio or other trims", () => {
  const comps = rankComparables(roadster, [
    miniOffer(31, "MINI Cooper S Cabrio Automatik"),
    miniOffer(32, "MINI Cooper S R57"),
    miniOffer(33, "MINI Cooper S Roadster Automatik"),
    miniOffer(34, "MINI Cooper S R59"),
    miniOffer(35, "MINI Cooper SD Roadster"),
    miniOffer(36, "MINI Cooper S Coupé R58"),
  ]);
  assert.deepEqual(comps.map((row) => row.key), ["mobile:33", "mobile:34"]);
});

test("major damage contributes an automatic cost range to each scenario", () => {
  const risks = riskChecks(roadster, `${roadster.name}\nNichtraucherfahrzeug. Fahrzeug nicht fahrbereit.`);
  assert.equal(risks.some(({ text }) => text === "Raucherfahrzeug"), false);
  const scenario = {
    vehicle: roadster, risks, market: intactMarket, demand: { level: "niedrig" },
    params: { recon: 350, transport: 150, standDays: 75, costPerDay: 7, minProfit: 1500, targetProfit: 3000 },
    extras: [{ id: "chain", cost: 1400 }, { id: "hu", cost: 250, on: false }],
  };
  const priced = calculate(scenario);
  assert.equal(priced.ok, true);
  assert.deepEqual(priced.repairCosts, { low: 3500, expected: 4500, high: 6500 });
  assert.equal(priced.costs.extra, 0);
  assert.equal(priced.costs.transport, 350);
  assert.equal(priced.profit, -2081);
  assert.equal(priced.profitLow, -4851);
  assert.ok(priced.profitHigh > priced.profit);
  assert.equal(priced.verdict, "pass");
  assert.equal(priced.conservativeBreakEven, 0);
  assert.doesNotMatch(priced.reasons.join(" "), /Mindestgewinn|Zielgewinn|Kostenvoranschlag/);
  const limited = calculate({ ...scenario, market: null });
  assert.equal(limited.ok, false);
  assert.deepEqual(limited.repairCosts, priced.repairCosts);
  assert.equal(limited.profit, undefined);
});

test("MINI Cabrio pricing is a low-confidence fallback when several observed offers exist", () => {
  const related = ["2010", "2011", "2012"].map((trim, i) => ({
    ...miniOffer(41 + i, `MINI Cooper S Cabrio Automatik ${trim}`), year: Number(trim), price: 8000 + 1000 * i,
  }));
  const proxy = evaluateListingMarket(roadster, related);
  assert.equal(proxy.market.proxy, true);
  assert.equal(proxy.market.confidence, "low");
  assert.ok(proxy.market.low < 8000);
  assert.ok(proxy.market.high > 10000);
  assert.equal(evaluateListingMarket(roadster, related.slice(0, 2)).market, null);
  assert.equal(evaluateListingMarket(roadster, related.map((row) => ({ ...row, origin: "research" }))).market, null);
  const direct = evaluateListingMarket(roadster, [...related, miniOffer(44, "MINI Cooper S Roadster")]);
  assert.equal(direct.market.proxy, undefined);
  assert.equal(direct.market.count, 1);
});

test("opening a saved MINI check invalidates Cabrio pricing and unpriced profit", () => {
  const saved = serializeCheck({
    _id: "mini-check", vehicle: roadster, market: intactMarket, comps: [miniOffer(31, "MINI Cooper S Cabrio Automatik")],
    risks: [{ level: "critical", text: "Motorschaden erwähnt" }],
    profit: 2619, verdict: "review", predictedSale: 8541,
  });
  assert.equal(saved.market, null);
  assert.deepEqual(saved.comps, []);
  assert.equal(saved.profit, null);
  assert.equal(saved.predictedSale, null);
  assert.equal(saved.verdict, "review");
});

test("saved checks with fallback prices recalculate a damage-adjusted result", () => {
  const saved = serializeCheck({
    _id: "mini-check", vehicle: roadster, market: intactMarket, params: null,
    comps: [7990, 8990, 10750].map((price, i) => ({ ...miniOffer(51 + i, "MINI Cooper S Cabrio Automatik"), price })),
    risks: [{ level: "critical", text: "Motorschaden erwähnt" }],
    profit: 2619, verdict: "review", predictedSale: 8541,
  });
  assert.equal(saved.market.proxy, true);
  assert.equal(saved.verdict, "pass");
  assert.ok(saved.profit < 0);
  assert.ok(calculate(saved).profit < 0);
});
