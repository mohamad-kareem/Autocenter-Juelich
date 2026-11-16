export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Pickup from "@/app/models/Pickup";
import RedPlate from "@/app/models/RedPlate";
import { getStaffUser } from "@/lib/messages";
import { serializePickup } from "@/lib/pickups";

/** GET /api/abholungen?status=open|done */
export async function GET(req) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const status = new URL(req.url).searchParams.get("status") === "done" ? "done" : "open";
  try {
    await dbConnect();
    const [docs, open, done, redPlates] = await Promise.all([
      Pickup.find({ status })
        .sort(status === "open" ? { date: 1, time: 1, createdAt: 1 } : { doneAt: -1 })
        .limit(status === "open" ? 200 : 100)
        .maxTimeMS(3000)
        .lean(),
      Pickup.countDocuments({ status: "open" }),
      Pickup.countDocuments({ status: "done" }),
      RedPlate.find().sort({ sort: 1, number: 1 }).select("number").lean(),
    ]);
    // undated pickups at the end
    const rows = docs.map(serializePickup);
    if (status === "open") rows.sort((a, b) => (a.date ? 0 : 1) - (b.date ? 0 : 1));
    // the red plates managed under "Rote Kennzeichen"
    const plates = redPlates.map((p) => p.number).filter(Boolean);
    return Response.json({ pickups: rows, counts: { open, done }, plates });
  } catch (err) {
    console.error("PICKUPS_LIST_ERROR:", err?.message || err);
    return Response.json({ error: "Abholungen konnten nicht geladen werden." }, { status: 500 });
  }
}
