// Server helpers for red plates.

import mongoose from "mongoose";
import RedTrip from "@/app/models/RedTrip";
import Vehicle from "@/app/models/Vehicle";
import { berlinDay } from "@/lib/sales";
import { RP_MESSAGES, normVinRP } from "@/lib/redPlates";

export const isId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));

export class RPError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function rpError(err, fallback = "Speichern fehlgeschlagen") {
  if (err instanceof RPError) return Response.json({ error: err.message }, { status: err.status });
  if (err?.code === 11000) return Response.json({ error: "Dieses Kennzeichen gibt es bereits." }, { status: 409 });
  console.error("REDPLATE_ERROR:", err?.message || err);
  return Response.json({ error: fallback }, { status: 500 });
}

export function serializeTrip(d) {
  return {
    _id: String(d._id),
    plateId: String(d.plateId),
    start: d.start ? new Date(d.start).toISOString() : null,
    end: d.end ? new Date(d.end).toISOString() : null,
    type: d.type || "PKW",
    maker: d.maker || "",
    vin: d.vin || "",
    vehicleId: d.vehicleId ? String(d.vehicleId) : "",
    route: d.route || "",
    driver: d.driver || "",
    rotbuchNr: d.rotbuchNr ?? null,
    marked: Boolean(d.marked),
    note: d.note || "",
  };
}

const str = (v, max) => String(v ?? "").trim().slice(0, max);

/** Reads and checks a trip from the request. Returns the fields to save. */
export async function readTrip(body, { existing = null } = {}) {
  const plateId = existing ? existing.plateId : body.plateId;
  if (!isId(plateId)) throw new RPError("Kennzeichen fehlt.");
  const start = body.start ? new Date(body.start) : null;
  const end = body.end ? new Date(body.end) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new RPError(RP_MESSAGES.needTimes);
  if (end <= start) throw new RPError(RP_MESSAGES.endAfterStart);

  const clash = await RedTrip.findOne({
    plateId,
    start: { $lt: end },
    end: { $gt: start },
    ...(existing ? { _id: { $ne: existing._id } } : {}),
  })
    .select("_id")
    .lean();
  if (clash) throw new RPError(RP_MESSAGES.overlap, 409);

  const vin = normVinRP(body.vin).slice(0, 17);
  const maker = str(body.maker, 160);
  let vehicle = null;
  if (vin) vehicle = await Vehicle.findOne({ vin }).select("purchaseDate redPlates name").lean();
  if (!vehicle && maker) vehicle = await Vehicle.findOne({ name: maker, redPlateUse: true }).select("purchaseDate redPlates name vin").lean();

  if (vehicle?.purchaseDate && berlinDay(start) < vehicle.purchaseDate) throw new RPError(RP_MESSAGES.beforePurchase, 409);

  const fields = {
    plateId,
    start,
    end,
    type: body.type === "PKW" || !body.type ? "PKW" : str(body.type, 20),
    maker,
    vin: vin || (vehicle?.vin ? normVinRP(vehicle.vin) : ""),
    vehicleId: vehicle?._id || null,
    route: str(body.route, 200),
    driver: str(body.driver, 80),
  };

  // Rotbuch number: taken when the trip is new or the car changed, then it stays
  const carChanged = !existing || normVinRP(existing.vin) !== fields.vin || String(existing.vehicleId || "") !== String(fields.vehicleId || "");
  if (carChanged) {
    fields.rotbuchNr = vehicle?.redPlates?.find((r) => String(r.plateId) === String(plateId))?.nr ?? null;
  }
  return fields;
}
