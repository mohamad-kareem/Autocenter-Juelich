export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import RedPlate from "@/app/models/RedPlate";
import { getStaffUser } from "@/lib/messages";
import { rpError } from "@/lib/redPlatesServer";

/** POST { number } – add a red plate */
export async function POST(req) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const number = String(b.number || "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, 20);
  if (!/^[A-ZÄÖÜ]{1,3}[- ]?[0-9A-Z -]{2,12}$/.test(number) || !/\d/.test(number)) {
    return Response.json({ error: "Bitte das Kennzeichen eingeben, z. B. DN-06123." }, { status: 400 });
  }
  try {
    await dbConnect();
    const count = await RedPlate.countDocuments();
    const doc = await RedPlate.create({ number, sort: count });
    return Response.json({ plate: { _id: String(doc._id), number: doc.number } }, { status: 201 });
  } catch (err) {
    return rpError(err, "Kennzeichen konnte nicht gespeichert werden.");
  }
}
