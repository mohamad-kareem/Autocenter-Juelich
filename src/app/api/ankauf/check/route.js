export const runtime = "nodejs";
export const maxDuration = 180;

import dbConnect from "@/lib/mongodb";
import DealCheck from "@/app/models/DealCheck";
import { getStaffUser } from "@/lib/messages";
import { foundCount, listingSource, parseListingHtml, parseListingText } from "@/lib/listingParser";
import { fetchListingHtml, listingDescription } from "@/lib/listingFetch";
import { researchListing } from "@/lib/dealCheckAi";
import { searchComparables, verifyResearchListings } from "@/lib/marketSearch";
import { loadBrain } from "@/lib/brainServer";
import { BRAIN_SEED_VERSION } from "@/lib/brainSeed";
import { brainParams, demandEstimate, expectedCosts, matchIssues, ownSalesFor, withDefaults } from "@/lib/brain";
import { calculate, riskChecks } from "@/lib/dealCheck";
import { evaluateListingMarket } from "@/lib/dealerMarket";
import { loadMarketHistory, saveMarketHistory } from "@/lib/marketHistory";
import { serializeCheck } from "@/lib/dealCheckAi";
import { drivingTime, getCompanyLocation } from "@/lib/travel";

/** driving time company → listing place (max. 15 s, otherwise without) */
function travelTo(location) {
  const to = String(location || "").trim();
  if (to.length < 4) return Promise.resolve(null);
  const work = (async () => drivingTime(await getCompanyLocation(), `${to}, Deutschland`))().catch(() => null);
  return Promise.race([work, new Promise((r) => setTimeout(() => r(null), 15_000))]);
}

/** GET – the last checks (summary) */
export async function GET() {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    await dbConnect();
    const rows = await DealCheck.find({}).sort({ createdAt: -1 }).limit(40)
      .select("url source vehicle description createdBy createdAt purchase risks market comps params extras issues demand ownSales travel").lean();
    return Response.json({
      checks: rows.map((d) => {
        const { verdict, profit } = serializeCheck(d);
        return {
          _id: String(d._id),
          url: d.url,
          source: d.source,
          name: d.vehicle?.name || "",
          image: d.vehicle?.image || "",
          adPrice: d.vehicle?.adPrice ?? null,
          verdict,
          boughtPrice: d.purchase?.price ?? null,
          soldPrice: d.purchase?.soldPrice ?? null,
          profit,
          createdBy: d.createdBy,
          createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : "",
        };
      }),
    });
  } catch {
    return Response.json({ error: "Verlauf konnte nicht geladen werden." }, { status: 500 });
  }
}

/**
 * POST { url } or { text, url? } – analyse a listing:
 * read the listing → market research (Gemini + Google Search) → risks + calculation → save.
 */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const url = String(body?.url || "").trim().slice(0, 1000);
  const text = String(body?.text || "").slice(0, 200_000);

  let vehicle;
  let description;
  if (text.trim()) {
    vehicle = parseListingText(text, url);
    description = text.slice(0, 12000);
  } else {
    if (!listingSource(url)) return Response.json({ error: "Bitte einen Link von mobile.de, Kleinanzeigen oder AutoScout24 einfügen." }, { status: 400 });
    const page = await fetchListingHtml(url);
    if (page.error) return Response.json({ error: "Das Portal hat den automatischen Zugriff auf das Inserat blockiert oder ist gerade nicht erreichbar.", blocked: Boolean(page.blocked) }, { status: 422 });
    vehicle = parseListingHtml(page.html, url);
    description = listingDescription(page.html);
  }
  if (foundCount(vehicle) < 2) {
    return Response.json(
      { error: "Das Inserat enthält zu wenige auslesbare Fahrzeugdaten für eine Schätzung.", blocked: true },
      { status: 422 },
    );
  }
  if (body?.adPrice && !vehicle.adPrice) vehicle.adPrice = Number(body.adPrice) || null;

  // the brain (knowledge + what was learned from own sales); seed knowledge when the database is down
  const [brainDoc, ai, own, archive, travel] = await Promise.all([
    loadBrain().catch(() => null),
    researchListing(vehicle, description),
    searchComparables(vehicle).catch(() => ({ comps: [], searches: [] })),
    loadMarketHistory(vehicle).catch(() => []),
    travelTo(vehicle.location),
  ]);
  const brain = withDefaults(brainDoc || {});
  const aiError = ai.ok ? "" : ai.error;

  const r = ai.research || {};
  const aiComps = (Array.isArray(r.comparables) ? r.comparables : []).slice(0, 20).map((row) => ({ ...row, origin: "research" }));
  const live = own.comps.length < 6 ? await verifyResearchListings(vehicle, aiComps, own.comps) : own.comps;
  const observed = [...live, ...(own.alternatives || [])];
  const historyWarning = await saveMarketHistory(observed).then(() => "").catch(() => "Die Marktbeobachtungen konnten nicht gespeichert werden.");
  const ownSales = ownSalesFor(vehicle, brain);
  const { market, comps } = evaluateListingMarket(vehicle, [...observed, ...archive, ...aiComps], ownSales);
  const risks = riskChecks(vehicle, description, { marketValue: market, fraudPct: brain.settings.fraudBelowMarketPct });
  const issues = matchIssues(vehicle, description, brain);
  const extras = expectedCosts(vehicle, description, issues, brain);
  const demand = demandEstimate(vehicle, description, brain, { price: market?.value || vehicle.adPrice });
  const params = { ...brainParams(brain), standDays: demand.days };
  const calc = calculate({ vehicle, market, params, extras, risks, issues, demand, ownSales, travel });

  const research = {
    identified: String(r.identified || "").slice(0, 200),
    knownIssues: (Array.isArray(r.knownIssues) ? r.knownIssues : []).slice(0, 10),
    listingNotes: (Array.isArray(r.listingNotes) ? r.listingNotes : []).map(String).slice(0, 10),
    questionsForSeller: (Array.isArray(r.questionsForSeller) ? r.questionsForSeller : []).map(String).slice(0, 10),
    generation: String(r.generation || "").slice(0, 200),
    recalls: (Array.isArray(r.recalls) ? r.recalls : [])
      .map((x) => (typeof x === "string" ? { title: x, note: "" } : { title: String(x?.title || "").slice(0, 200), note: String(x?.note || "").slice(0, 400) }))
      .filter((x) => x.title)
      .slice(0, 8),
    priceDrivers: (Array.isArray(r.priceDrivers) ? r.priceDrivers : []).map(String).filter(Boolean).slice(0, 10),
    strengths: (Array.isArray(r.strengths) ? r.strengths : []).map(String).filter(Boolean).slice(0, 10),
    inspectionFocus: (Array.isArray(r.inspectionFocus) ? r.inspectionFocus : []).map(String).filter(Boolean).slice(0, 12),
    demand: String(r.demand || ""),
    demandNote: String(r.demandNote || "").slice(0, 400),
    summary: String(r.summary || "").slice(0, 1500),
  };

  try {
    await dbConnect();
    const doc = await DealCheck.create({
      url: vehicle.url || url,
      source: vehicle.source || listingSource(url) || "",
      vehicle,
      description: description.slice(0, 12000),
      research,
      comps,
      market,
      risks,
      extras,
      issues,
      demand,
      ownSales,
      params,
      travel,
      predictedSale: calc.ok ? calc.sale : null,
      predictedSaleBase: calc.ok && market.basis === "asking" && market.confidence !== "low" ? calc.saleBeforeCalibration : null,
      brainVersion: BRAIN_SEED_VERSION,
      sources: ai.sources || [],
      searches: own.searches,
      model: ai.model || "",
      aiError,
      verdict: calc.verdict,
      profit: calc.ok ? calc.profit : null,
      createdBy: user.name || user.email || "",
    });
    return Response.json({ check: serializeCheck(doc.toObject()), warning: historyWarning || undefined });
  } catch {
    // analysis worked – show it even if saving failed
    return Response.json({
      check: serializeCheck({ _id: "", url, source: vehicle.source, vehicle, description, research, comps, market, risks, extras, issues, demand, ownSales, params, travel, sources: ai.sources || [], searches: own.searches, model: ai.model || "", aiError }),
      warning: "Die Analyse konnte nicht gespeichert werden.",
    });
  }
}
