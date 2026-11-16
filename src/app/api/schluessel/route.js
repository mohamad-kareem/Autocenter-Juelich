export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { getCarsSafe } from "@/lib/mobilede";

const LOAD_ERROR = "Fehler beim Laden der Schlüssel- und Fahrzeugliste";
/** chassis numbers compared without spaces, dashes and case */
const normVin = (v) => String(v || "").replace(/[\s-]+/g, "").toUpperCase();

/** first photo + title of the website ad, by chassis number (never blocks longer than 4 s) */
async function adsByVin() {
  const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 4000));
  const cars = await Promise.race([getCarsSafe({ revalidate: 600 }), timeout]);
  const map = new Map();
  for (const c of cars || []) {
    const vin = normVin(c.raw?.vin);
    const img = (c.images || []).find((i) => i && !i.startsWith("/"));
    if (vin && img && !map.has(vin)) map.set(vin, { image: img, title: c.title || "" });
  }
  return map;
}

/**
 * GET /api/schluessel – read-only list for the key board.
 * Sold cars whose key left the board are left out: no key number ("" or "–") and 0 keys,
 * or already handed over (then they are also gone from the dashboard).
 */
export async function GET() {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    await dbConnect();
    const [docs, ads] = await Promise.all([
      Vehicle.find()
        .select("name vin keyNumber keyCount keyNote phase sale.handedOverAt")
        .sort({ name: 1 })
        .limit(2000)
        .maxTimeMS(4000)
        .lean(),
      adsByVin(),
    ]);
    const cars = [];
    for (const d of docs) {
      const sold = d.phase === "verkauft";
      const keyNumber = String(d.keyNumber || "").trim();
      const noKey = !keyNumber || keyNumber === "–" || keyNumber === "-";
      const keyCount = d.keyCount == null ? 2 : Number(d.keyCount);
      if (sold && ((noKey && keyCount === 0) || d.sale?.handedOverAt)) continue;
      const ad = ads.get(normVin(d.vin));
      cars.push({
        _id: String(d._id),
        name: d.name || "",
        vin: d.vin || "",
        keyNumber: noKey ? "" : keyNumber,
        keyCount,
        keyNote: d.keyNote || "",
        sold,
        image: ad?.image || "",
        adTitle: ad?.title || "",
      });
    }
    return Response.json({ cars });
  } catch (err) {
    console.error("KEYS_LIST_ERROR:", err?.message || err);
    return Response.json({ error: LOAD_ERROR }, { status: 500 });
  }
}
