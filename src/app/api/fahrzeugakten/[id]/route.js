export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import Task from "@/app/models/Task";
import Contract from "@/app/models/Contract";
import RedPlate from "@/app/models/RedPlate";
import RedTrip from "@/app/models/RedTrip";
import Pickup from "@/app/models/Pickup";
import VehicleFile from "@/app/models/VehicleFile";
import { getStaffUser } from "@/lib/messages";
import {
  SaleError,
  contractRow,
  errorResponse,
  handOver,
  isId,
  markAvailable,
  markSoldManually,
  serializeVehicle,
} from "@/lib/salesServer";
import { readVehicleFields } from "@/lib/vehicleFields";
import { serializeTask } from "@/lib/tasks";
import { clearSoldCache } from "@/lib/soldCars";
import { DAY_RE, berlinDay, parseEuro, str } from "@/lib/sales";

async function full(id) {
  const doc = await Vehicle.findById(id).lean();
  if (!doc) throw new SaleError("Fahrzeugakte nicht gefunden.", 404);
  const contracts = await Contract.find({ vehicleId: doc._id, status: { $ne: "draft" } }).sort({ date: -1 }).lean();
  // the car's own tasks + tasks from its purchase contracts (to do before handover)
  const tasks = await Task.find({ $or: [{ vehicleId: doc._id }, { contractId: { $in: contracts.map((c) => c._id) } }] })
    .sort({ status: -1, createdAt: 1 })
    .lean();
  // red plates assigned on the "Rote Kennzeichen" page (with the Rotbuch number)
  const assigned = (doc.redPlates || []).filter((r) => r?.plateId);
  const plates = assigned.length ? await RedPlate.find({ _id: { $in: assigned.map((r) => r.plateId) } }).select("number").lean() : [];
  const numberOf = new Map(plates.map((p) => [String(p._id), p.number]));
  return {
    vehicle: serializeVehicle(doc),
    tasks: tasks.map(serializeTask),
    contracts: contracts.map(contractRow),
    redPlates: assigned
      .filter((r) => numberOf.has(String(r.plateId)))
      .map((r) => ({ plateId: String(r.plateId), number: numberOf.get(String(r.plateId)), nr: r.nr ?? null })),
  };
}

export async function GET(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    return Response.json(await full(id));
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * PATCH /api/fahrzeugakten/:id
 *  { ...fields }                                  edit
 *  { action: "sold", buyerName, buyerPhone, date } sold without contract
 *  { action: "available" }                         back on the lot (also on the website)
 *  { action: "handover" }                          Übergeben
 *  { action: "claim", date, what, where, cost }    Reklamation
 *  { action: "removeClaim", claimId }
 *  { action: "task", title }                       add a task to the car
 */
export async function PATCH(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const who = user.name || user.email || "Team";

  try {
    await dbConnect();
    const doc = await Vehicle.findById(id);
    if (!doc) throw new SaleError("Fahrzeugakte nicht gefunden.", 404);
    const action = body?.action;

    if (action === "sold") {
      if (!str(body.buyerName)) throw new SaleError("Bitte den Käufer angeben.", 400);
      await markSoldManually({ vehicle: doc, buyerName: body.buyerName, buyerPhone: body.buyerPhone, date: body.date, user });
      clearSoldCache();
    } else if (action === "available") {
      await markAvailable({ vehicleId: id });
      clearSoldCache();
    } else if (action === "handover") {
      await handOver({ vehicleId: id });
    } else if (action === "claim") {
      const what = str(body.what, 300);
      if (!what) throw new SaleError("Bitte beschreiben, was reklamiert wurde.", 400);
      doc.claims.push({
        date: DAY_RE.test(String(body.date || "")) ? body.date : berlinDay(),
        what,
        where: str(body.where, 160),
        cost: parseEuro(body.cost) ?? 0,
        createdBy: who,
      });
      await doc.save();
    } else if (action === "removeClaim") {
      doc.claims = doc.claims.filter((c) => String(c._id) !== String(body.claimId));
      await doc.save();
    } else if (action === "task") {
      const title = str(body.title, 160);
      if (!title) throw new SaleError("Bitte eine Aufgabe eingeben.", 400);
      const short = String(doc.name || "Fahrzeug").split(" ").slice(0, 3).join(" ");
      await Task.create({ title: `${short}: ${title}`, day: berlinDay(), category: "fahrzeug", createdBy: who, vehicleId: doc._id });
    } else {
      const fields = readVehicleFields(body);
      if (fields.phase === "verkauft" && doc.phase !== "verkauft") {
        throw new SaleError("Bitte „Als verkauft markieren“ verwenden – dabei werden Käufer und Datum gespeichert.", 400);
      }
      if (fields.phase && fields.phase !== "verkauft" && doc.phase === "verkauft") {
        await markAvailable({ vehicleId: id });
        clearSoldCache();
        delete fields.phase;
        const fresh = await Vehicle.findById(id);
        fresh.set(fields);
        if (body.phase) fresh.phase = body.phase;
        await fresh.save();
      } else {
        if (fields.keyNumber) {
          const clash = await Vehicle.findOne({ _id: { $ne: doc._id }, keyNumber: fields.keyNumber }).select("name").lean();
          if (clash) throw new SaleError(`Schlüsselnummer ${fields.keyNumber} ist bereits vergeben (${clash.name}).`, 409);
        }
        doc.set(fields);
        await doc.save();
      }
    }

    return Response.json(await full(id));
  } catch (err) {
    return errorResponse(err, "Änderung konnte nicht gespeichert werden.");
  }
}

/**
 * DELETE /api/fahrzeugakten/:id – removes the vehicle file with its own tasks and the Schein photo.
 * Contracts, pickups and red-plate trips keep their own copy of the car data and are only unlinked.
 */
export async function DELETE(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await Vehicle.findById(id).select("_id").lean();
    if (!doc) throw new SaleError("Fahrzeugakte nicht gefunden.", 404);
    await Promise.all([
      Task.deleteMany({ vehicleId: doc._id }),
      VehicleFile.deleteMany({ vehicle: doc._id }),
      Contract.updateMany({ vehicleId: doc._id }, { $set: { vehicleId: null } }),
      Pickup.updateMany({ vehicleId: doc._id }, { $set: { vehicleId: null } }),
      RedTrip.updateMany({ vehicleId: doc._id }, { $set: { vehicleId: null } }),
    ]);
    await Vehicle.deleteOne({ _id: doc._id });
    clearSoldCache();
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Fahrzeug konnte nicht gelöscht werden.");
  }
}
