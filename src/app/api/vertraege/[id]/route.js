export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import { getStaffUser } from "@/lib/messages";
import {
  SaleError,
  cancelContract,
  correctContract,
  createSale,
  errorResponse,
  isId,
  deleteContract,
  saveDraft,
  serializeContract,
  uncancelContract,
} from "@/lib/salesServer";
import { clearSoldCache } from "@/lib/soldCars";
import { DAY_RE, berlinDay } from "@/lib/sales";

const label = (u) => u?.name || u?.email || "Team";

export async function GET(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await Contract.findById(id).lean();
    if (!doc) return Response.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
    return Response.json({ contract: serializeContract(doc) });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * PATCH /api/vertraege/:id – { action, ... }
 *  draft | finalize          (drafts, all staff)
 *  paid { paid, paidAt }     (all staff, logged)
 *  star                      (personal marker)
 *  correct { ...form }       (admin)
 *  cancel { reason, makeAvailable } (admin)
 */
export async function PATCH(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const isAdmin = user.role === "admin";
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  try {
    const action = body?.action;
    if (action === "draft") {
      const doc = await saveDraft({ body, user, draftId: id });
      return Response.json({ contract: { _id: String(doc._id), status: doc.status } });
    }
    if (action === "finalize") {
      const doc = await createSale({ body, user, draftId: id });
      clearSoldCache();
      return Response.json({ contract: { _id: String(doc._id), number: doc.number, status: doc.status } });
    }
    if (action === "uncancel") {
      if (!isAdmin) throw new SaleError("Nur Administratoren dürfen ein Storno aufheben.", 403);
      const doc = await uncancelContract({ id, user });
      clearSoldCache();
      return Response.json({ contract: serializeContract(doc) });
    }
    if (action === "correct" || action === "cancel") {
      // editing: all staff (logged) · cancelling: admins only
      if (action === "cancel" && !isAdmin) throw new SaleError("Nur Administratoren dürfen Verträge stornieren.", 403);
      const doc =
        action === "correct"
          ? await correctContract({ id, body, user })
          : await cancelContract({
              id,
              reason: body.reason,
              makeAvailable: Boolean(body.makeAvailable),
              freeNumber: Boolean(body.freeNumber),
              user,
            });
      clearSoldCache();
      return Response.json({ contract: serializeContract(doc) });
    }

    await dbConnect();
    const doc = await Contract.findById(id);
    if (!doc) throw new SaleError("Vertrag nicht gefunden.", 404);

    if (action === "archive") {
      if (!isAdmin) throw new SaleError("Nur Administratoren dürfen Verträge archivieren.", 403);
      if (doc.status === "draft") throw new SaleError("Entwürfe können nicht archiviert werden.", 409);
      const archived = Boolean(body.archived);
      doc.archived = archived;
      doc.archivedAt = archived ? new Date() : null;
      doc.archivedBy = archived ? label(user) : "";
      doc.log.push({ by: label(user), action: archived ? "Archiviert" : "Aus dem Archiv geholt" });
      await doc.save();
      return Response.json({ contract: serializeContract(doc) });
    }

    if (action === "paid") {
      if (doc.status !== "active") throw new SaleError("Nur gespeicherte Verträge haben einen Zahlungsstatus.", 409);
      const paid = Boolean(body.paid);
      const paidAt = paid ? (DAY_RE.test(String(body.paidAt || "")) ? body.paidAt : berlinDay()) : "";
      doc.log.push({
        by: label(user),
        action: paid ? "Als bezahlt markiert" : "Bezahlung zurückgesetzt",
        changes: [
          {
            field: "Zahlungsstatus",
            from: doc.paid ? `Bezahlt ${doc.paidAt}` : "Restbetrag offen",
            to: paid ? `Bezahlt ${paidAt}` : "Restbetrag offen",
          },
        ],
      });
      doc.paid = paid;
      doc.paidAt = paidAt;
      await doc.save();
      return Response.json({ contract: serializeContract(doc) });
    }

    throw new SaleError("Unbekannte Aktion.", 400);
  } catch (err) {
    return errorResponse(err, "Änderung konnte nicht gespeichert werden.");
  }
}

/** DELETE ?freeNumber=1&available=1 – admin: removes the contract completely */
export async function DELETE(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Nur Administratoren dürfen Verträge löschen." }, { status: 403 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const sp = new URL(req.url).searchParams;
  try {
    await deleteContract({ id, freeNumber: sp.get("freeNumber") === "1", makeAvailable: sp.get("available") !== "0" });
    clearSoldCache();
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Vertrag konnte nicht gelöscht werden.");
  }
}
