export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import PrivateContract from "@/app/models/PrivateContract";
import { getAdminUser, getStaffUser } from "@/lib/messages";
import { buildContractFilter, buildPrivateFilter } from "@/lib/contractQuery";
import { privateRow } from "@/lib/privateContract";
import { contractRow, createSale, errorResponse, saveDraft } from "@/lib/salesServer";
import { clearSoldCache } from "@/lib/soldCars";
import { remaining } from "@/lib/sales";

/** GET /api/vertraege?scope=year|archive&year=&tab=&q=&month=  (tab=privat → private contracts) */
export async function GET(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  if (sp.get("scope") === "archive" && !(await getAdminUser())) {
    return Response.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  try {
    await dbConnect();
    const { tabs, tab: saleTab, year, scope } = buildContractFilter(sp);
    const privateFilter = buildPrivateFilter(sp);
    const isPrivate = sp.get("tab") === "privat";
    const tab = isPrivate ? "privat" : saleTab;
    const [docs, privateDocs, privateCount, ...counts] = await Promise.all([
      isPrivate
        ? []
        : Contract.find(tabs[saleTab])
        .select("number formerNumber status date buyer.name buyer.phone vehicle.name vehicle.vin total deposit paid paidAt paymentMethod")
        .sort({ date: -1, seq: -1, createdAt: -1 })
        .limit(1000)
        .maxTimeMS(4000)
        .lean(),
      isPrivate
        ? PrivateContract.find(privateFilter).select("date sellerName buyerName vehicleName vin price paid").sort({ date: -1, createdAt: -1 }).limit(1000).maxTimeMS(4000).lean()
        : [],
      PrivateContract.countDocuments(privateFilter).maxTimeMS(3000),
      ...Object.values(tabs).map((f) => Contract.countDocuments(f).maxTimeMS(3000)),
    ]);
    const rows = docs.map(contractRow);
    const active = rows.filter((r) => r.status === "active");
    return Response.json({
      rows,
      tab,
      year,
      scope,
      privateRows: privateDocs.map(privateRow),
      counts: { ...Object.fromEntries(Object.keys(tabs).map((k, i) => [k, counts[i]])), privat: privateCount },
      sums: {
        total: active.reduce((s, r) => s + r.total, 0),
        open: active.filter((r) => !r.paid).reduce((s, r) => s + remaining(r.total, r.deposit), 0),
      },
    });
  } catch (err) {
    return errorResponse(err, "Verträge konnten nicht geladen werden.");
  }
}

/** POST /api/vertraege – { mode: "final"|"draft", draftId?, confirmWarnings?, ...form } */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  try {
    const doc =
      body?.mode === "draft"
        ? await saveDraft({ body, user, draftId: body.draftId || "" })
        : await createSale({ body, user, draftId: body.draftId || "" });
    clearSoldCache();
    return Response.json({ contract: { _id: String(doc._id), number: doc.number || "", status: doc.status } }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Vertrag konnte nicht gespeichert werden.");
  }
}
