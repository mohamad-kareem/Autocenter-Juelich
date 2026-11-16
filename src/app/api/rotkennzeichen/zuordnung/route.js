export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedPlate from "@/app/models/RedPlate";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { isId, rpError } from "@/lib/redPlatesServer";
import { ROTBUCH_MAX } from "@/lib/redPlates";

/**
 * PUT { changes: [{ _id, redPlates: [{ plateId, nr }], purchaseDate }] }
 * Saves which cars are on which plate (and their Rotbuch numbers / purchase date).
 */
export async function PUT(req) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const changes = Array.isArray(b.changes) ? b.changes.filter((c) => isId(c?._id)) : [];
  if (!changes.length) return Response.json({ ok: true, updated: 0 });

  try {
    await dbConnect();
    const [plates, all] = await Promise.all([
      RedPlate.find().lean(),
      Vehicle.find().select("name vin redPlates purchaseDate").lean(),
    ]);
    const plateName = new Map(plates.map((p) => [String(p._id), p.number]));
    const byId = new Map(all.map((v) => [String(v._id), { ...v, redPlates: (v.redPlates || []).map((r) => ({ plateId: String(r.plateId), nr: r.nr ?? null })) }]));

    // apply the draft
    for (const c of changes) {
      const v = byId.get(String(c._id));
      if (!v) continue;
      const seen = new Set();
      v.redPlates = (Array.isArray(c.redPlates) ? c.redPlates : [])
        .filter((r) => plateName.has(String(r?.plateId)) && !seen.has(String(r.plateId)) && seen.add(String(r.plateId)))
        .map((r) => ({ plateId: String(r.plateId), nr: r.nr === "" || r.nr == null ? null : Number(r.nr) }));
      if (typeof c.purchaseDate === "string" && (c.purchaseDate === "" || /^\d{4}-\d{2}-\d{2}$/.test(c.purchaseDate))) v.purchaseDate = c.purchaseDate;
      v.changed = true;
    }

    // check: numbers 1–20, each number once per book
    const used = new Map();
    for (const v of byId.values()) {
      for (const r of v.redPlates) {
        if (r.nr == null) continue;
        const label = v.name || v.vin || "Fahrzeug";
        if (!Number.isInteger(r.nr) || r.nr < 1 || r.nr > ROTBUCH_MAX) {
          return Response.json({ error: `${label}: Rotbuch-Nr. (${plateName.get(r.plateId)}) muss zwischen 1 und ${ROTBUCH_MAX} liegen.` }, { status: 400 });
        }
        const key = `${r.plateId}:${r.nr}`;
        if (used.has(key)) {
          return Response.json({ error: `Rotbuch-Nr. ${r.nr} (${plateName.get(r.plateId)}) ist doppelt vergeben.` }, { status: 409 });
        }
        used.set(key, true);
      }
    }

    const ops = [...byId.values()]
      .filter((v) => v.changed)
      .map((v) => ({
        updateOne: {
          filter: { _id: v._id },
          update: { $set: { redPlates: v.redPlates, redPlateUse: v.redPlates.length > 0, purchaseDate: v.purchaseDate || "" } },
        },
      }));
    if (ops.length) await Vehicle.bulkWrite(ops);
    return Response.json({ ok: true, updated: ops.length });
  } catch (err) {
    return rpError(err, "Fehler beim Speichern");
  }
}
