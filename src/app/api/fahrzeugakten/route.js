export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import Task from "@/app/models/Task";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, serializeVehicle } from "@/lib/salesServer";
import { readVehicleFields } from "@/lib/vehicleFields";
import { PHASE_KEYS, berlinDay, normVin } from "@/lib/sales";

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** GET /api/fahrzeugakten?phase=&q= */
export async function GET(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const phase = PHASE_KEYS.includes(sp.get("phase")) ? sp.get("phase") : "";
  const q = String(sp.get("q") || "").trim().slice(0, 80);

  const base = {};
  if (q) {
    const rx = { $regex: esc(q), $options: "i" };
    base.$or = [{ name: rx }, { vin: { $regex: esc(normVin(q)), $options: "i" } }, { internalNumber: rx }, { keyNumber: rx }, { "sale.buyerName": rx }];
  }

  try {
    await dbConnect();
    const [docs, grouped] = await Promise.all([
      Vehicle.find(phase ? { ...base, phase } : base)
        .select("-saleHistory")
        .sort({ updatedAt: -1 })
        .limit(500)
        .maxTimeMS(4000)
        .lean(),
      Vehicle.aggregate([{ $match: base }, { $group: { _id: "$phase", n: { $sum: 1 } } }]).option({ maxTimeMS: 3000 }),
    ]);
    const open = await Task.aggregate([
      { $match: { vehicleId: { $in: docs.map((d) => d._id) }, status: "open" } },
      { $group: { _id: "$vehicleId", n: { $sum: 1 } } },
    ]).option({ maxTimeMS: 3000 });
    const openBy = new Map(open.map((o) => [String(o._id), o.n]));
    const counts = Object.fromEntries(PHASE_KEYS.map((k) => [k, 0]));
    for (const g of grouped) if (g._id in counts) counts[g._id] = g.n;
    counts.all = Object.values(counts).reduce((a, b) => a + b, 0);

    return Response.json({
      vehicles: docs.map((d) => ({ ...serializeVehicle(d), openTasks: openBy.get(String(d._id)) || 0 })),
      counts,
    });
  } catch (err) {
    return errorResponse(err, "Fahrzeuge konnten nicht geladen werden.");
  }
}

/** POST /api/fahrzeugakten – new vehicle file */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    const fields = readVehicleFields(body);
    if (!fields.name) return Response.json({ error: "Bitte die Fahrzeugbezeichnung angeben." }, { status: 400 });
    if (fields.phase === "verkauft") fields.phase = "platz";
    await dbConnect();
    const doc = await Vehicle.create({ inStockSince: berlinDay(), ...fields });
    return Response.json({ vehicle: serializeVehicle(doc) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Fahrzeugakte konnte nicht gespeichert werden.");
  }
}
