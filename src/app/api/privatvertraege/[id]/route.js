export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import { DAY_RE, berlinDay } from "@/lib/sales";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, inTransaction, isId } from "@/lib/salesServer";
import { applyPrivateSale, undoPrivateSale } from "@/lib/privateSale";
import { cleanPrivate, privateSummary } from "@/lib/privateContract";

async function guard(params) {
  if (!(await getStaffUser())) return { res: Response.json({ error: "Nicht angemeldet." }, { status: 401 }) };
  const { id } = await params;
  if (!isId(id)) return { res: Response.json({ error: "Ungültige ID." }, { status: 400 }) };
  return { id };
}

/** PATCH /api/privatvertraege/:id – update contract data or payment status. */
export async function PATCH(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  if (body?.action === "paid") {
    try {
      await dbConnect();
      const doc = await PrivateContract.findById(id).select("_id").lean();
      if (!doc) return Response.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
      const paid = Boolean(body.paid);
      const paidAt = paid ? (DAY_RE.test(String(body.paidAt || "")) ? body.paidAt : berlinDay()) : "";
      await PrivateContract.updateOne({ _id: id }, { $set: { paid, paidAt } });
      return Response.json({ paid, paidAt });
    } catch (err) {
      return errorResponse(err, "Aktion fehlgeschlagen.");
    }
  }

  if (body?.action) return Response.json({ error: "Unbekannte Aktion." }, { status: 400 });

  const data = cleanPrivate(body?.data);
  try {
    const sold = await inTransaction(async (session) => {
      const doc = await PrivateContract.findById(id, null, session ? { session } : {});
      if (!doc) return undefined;
      doc.set({ data, ...privateSummary(data) });
      doc.markModified("data");
      const res = await applyPrivateSale({ doc, user, session });
      await doc.save(session ? { session } : {});
      return res;
    });
    if (sold === undefined) return Response.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
    return Response.json({ ok: true, sold });
  } catch (err) {
    return errorResponse(err, "Vertrag konnte nicht gespeichert werden.");
  }
}

/** DELETE /api/privatvertraege/:id – the car becomes available again */
export async function DELETE(req, { params }) {
  const { res, id } = await guard(params);
  if (res) return res;
  try {
    await inTransaction(async (session) => {
      const doc = await PrivateContract.findById(id, null, session ? { session } : {}).select("vehicleId").lean();
      await undoPrivateSale(id, session, doc?.vehicleId || null);
      await PrivateContract.deleteOne({ _id: id }, session ? { session } : {});
    });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Vertrag konnte nicht gelöscht werden.");
  }
}
