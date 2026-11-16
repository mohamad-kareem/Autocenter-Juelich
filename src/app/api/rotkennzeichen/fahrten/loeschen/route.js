export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedTrip from "@/app/models/RedTrip";
import { getStaffUser } from "@/lib/messages";
import { isId, rpError } from "@/lib/redPlatesServer";

/** POST { ids } – delete several trips */
export async function POST(req) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const ids = (Array.isArray(b.ids) ? b.ids : []).filter(isId).slice(0, 500);
  if (!ids.length) return Response.json({ ok: true, deleted: 0 });
  try {
    await dbConnect();
    const res = await RedTrip.deleteMany({ _id: { $in: ids } });
    return Response.json({ ok: true, deleted: res.deletedCount });
  } catch (err) {
    return rpError(err, "Löschen fehlgeschlagen");
  }
}
