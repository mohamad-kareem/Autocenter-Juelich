export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedTrip from "@/app/models/RedTrip";
import { getStaffUser } from "@/lib/messages";
import { isId, readTrip, rpError, serializeTrip } from "@/lib/redPlatesServer";

/** PATCH – { marked?, note? } or the full trip */
export async function PATCH(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  try {
    await dbConnect();
    const doc = await RedTrip.findById(id);
    if (!doc) return Response.json({ error: "Eintrag nicht gefunden." }, { status: 404 });

    if (typeof body.marked === "boolean" || typeof body.note === "string") {
      if (typeof body.marked === "boolean") {
        doc.marked = body.marked;
        if (!body.marked) doc.note = "";
      }
      if (typeof body.note === "string" && doc.marked) doc.note = body.note.slice(0, 1000);
    } else {
      doc.set(await readTrip(body, { existing: doc }));
    }
    await doc.save();
    return Response.json({ trip: serializeTrip(doc.toObject()) });
  } catch (err) {
    return rpError(err);
  }
}

export async function DELETE(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    await RedTrip.deleteOne({ _id: id });
    return Response.json({ ok: true });
  } catch (err) {
    return rpError(err, "Löschen fehlgeschlagen");
  }
}
