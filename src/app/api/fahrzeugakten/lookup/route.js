export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Task from "@/app/models/Task";
import RedPlate from "@/app/models/RedPlate";
import PrivateContract from "@/app/models/PrivateContract";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, findVehicle, isId, serializeVehicle } from "@/lib/salesServer";
import { serializeTask } from "@/lib/tasks";
import { normVin, vehicleWarnings } from "@/lib/sales";

/** GET /api/fahrzeugakten/lookup?vin=&ad=&vehicle=&contract= – side panel of the contract form */
export async function GET(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const vin = normVin(sp.get("vin"));
  try {
    await dbConnect();
    const doc = await findVehicle({ vin, adId: sp.get("ad") || "", vehicleId: sp.get("vehicle") || "" });
    const vehicle = doc ? serializeVehicle(doc) : null;
    const tasks = doc ? await Task.find({ vehicleId: doc._id }).sort({ status: -1, createdAt: 1 }).lean() : [];
    // red plates assigned on the "Rote Kennzeichen" page
    const assigned = (doc?.redPlates || []).filter((r) => r?.plateId);
    const plates = assigned.length ? await RedPlate.find({ _id: { $in: assigned.map((r) => r.plateId) } }).select("number").lean() : [];
    const numberOf = new Map(plates.map((p) => [String(p._id), p.number]));
    // the contract that is open in the form – its own sale is no "already sold"
    let own = sp.get("contract") || "";
    if (vehicle?.sale && own && own !== String(vehicle.sale.contractId || "") && isId(own)) {
      const pc = await PrivateContract.findById(own).select("vehicleId").lean();
      if (pc && String(pc.vehicleId || "") === vehicle._id && !vehicle.sale.contractId) own = String(vehicle.sale.privateContractId || "");
    }
    return Response.json({
      vehicle,
      redPlates: assigned.filter((r) => numberOf.has(String(r.plateId))).map((r) => ({ plateId: String(r.plateId), number: numberOf.get(String(r.plateId)) })),
      tasks: tasks.map(serializeTask),
      warnings: vehicleWarnings(vehicle, { contractId: own, hasVin: Boolean(vin) }),
    });
  } catch (err) {
    return errorResponse(err, "Fahrzeugakte konnte nicht geladen werden.");
  }
}
