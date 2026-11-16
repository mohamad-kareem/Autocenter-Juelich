export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedTrip from "@/app/models/RedTrip";
import { getStaffUser } from "@/lib/messages";
import { readTrip, rpError, serializeTrip } from "@/lib/redPlatesServer";

/** GET ?from=ISO&to=ISO – trips of all plates in the period (start date) */
export async function GET(req) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const from = new Date(sp.get("from") || 0);
  const to = new Date(sp.get("to") || Date.now());
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return Response.json({ error: "Ungültiger Zeitraum." }, { status: 400 });
  try {
    await dbConnect();
    const docs = await RedTrip.find({ start: { $gte: from, $lt: to } }).sort({ start: 1 }).limit(3000).maxTimeMS(4000).lean();
    return Response.json({ trips: docs.map(serializeTrip) });
  } catch (err) {
    return rpError(err, "Fahrten konnten nicht geladen werden.");
  }
}

/** POST – new trip */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    await dbConnect();
    const fields = await readTrip(body);
    const doc = await RedTrip.create({ ...fields, createdBy: user.name || "" });
    return Response.json({ trip: serializeTrip(doc.toObject()) }, { status: 201 });
  } catch (err) {
    return rpError(err);
  }
}
