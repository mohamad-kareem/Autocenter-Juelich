export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedPlate from "@/app/models/RedPlate";
import RedTrip from "@/app/models/RedTrip";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { isId, rpError } from "@/lib/redPlatesServer";

/** DELETE – remove a plate (only while it has no trips) */
export async function DELETE(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const trips = await RedTrip.countDocuments({ plateId: id });
    if (trips) return Response.json({ error: `Dieses Kennzeichen hat ${trips} Fahrten und kann nicht entfernt werden.` }, { status: 409 });
    await Vehicle.updateMany({ "redPlates.plateId": id }, { $pull: { redPlates: { plateId: id } } });
    await Vehicle.updateMany({ redPlateUse: true, redPlates: { $size: 0 } }, { $set: { redPlateUse: false } });
    await RedPlate.deleteOne({ _id: id });
    return Response.json({ ok: true });
  } catch (err) {
    return rpError(err, "Kennzeichen konnte nicht entfernt werden.");
  }
}
