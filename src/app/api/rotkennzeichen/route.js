export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedPlate from "@/app/models/RedPlate";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { getCarsSafe } from "@/lib/mobilede";
import { rpError } from "@/lib/redPlatesServer";
import { normVinRP } from "@/lib/redPlates";

/** website photos by FIN and ad id (never blocks longer than 4 s) */
async function adImages() {
  const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 4000));
  const cars = await Promise.race([getCarsSafe({ revalidate: 600 }), timeout]);
  const byVin = new Map();
  const byAd = new Map();
  for (const c of cars || []) {
    const img = c.images?.[0];
    if (!img || img.startsWith("/")) continue;
    if (c.raw?.vin) byVin.set(normVinRP(c.raw.vin), img);
    if (c.id) byAd.set(String(c.id), img);
  }
  return { byVin, byAd };
}

/** GET – plates + all vehicle files (with red-plate data and photo) */
export async function GET() {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    await dbConnect();
    const [plates, docs, imgs] = await Promise.all([
      RedPlate.find().sort({ sort: 1, number: 1 }).lean(),
      Vehicle.find()
        .select("name vin adId phase purchaseDate redPlateUse redPlates sale.soldAt createdAt")
        .sort({ name: 1 })
        .limit(2000)
        .lean(),
      adImages(),
    ]);
    return Response.json({
      plates: plates.map((p) => ({ _id: String(p._id), number: p.number })),
      vehicles: docs.map((d) => ({
        _id: String(d._id),
        name: d.name || "",
        vin: d.vin || "",
        purchaseDate: d.purchaseDate || "",
        redPlateUse: Boolean(d.redPlateUse),
        redPlates: (d.redPlates || []).map((r) => ({ plateId: String(r.plateId), nr: r.nr ?? null })),
        sold: d.phase === "verkauft",
        soldAt: d.phase === "verkauft" ? d.sale?.soldAt || "" : "",
        image: imgs.byVin.get(normVinRP(d.vin)) || imgs.byAd.get(String(d.adId || "")) || "",
      })),
    });
  } catch (err) {
    return rpError(err, "Daten konnten nicht geladen werden.");
  }
}
