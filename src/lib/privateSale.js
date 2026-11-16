// Private contract (TÜV-SÜD-Formular) → the same follow-ups as a normal Kaufvertrag:
// vehicle file marked as sold (dashboard, Fahrzeugverwaltung, website), buyer in Kunden,
// special agreements as tasks of the car. Server only.

import Vehicle from "@/app/models/Vehicle";
import Task from "@/app/models/Task";
import { findVehicle, upsertCustomer } from "@/lib/salesServer";
import { berlinDay, buyerAddress, normVin } from "@/lib/sales";
import { isoDate } from "@/lib/privateContract";
import { clearSoldCache } from "@/lib/soldCars";

const s = (v) => String(v ?? "").trim();
const userLabel = (u) => s(u?.name || u?.email) || "Team";
const carShort = (name) => s(name).split(/\s+/).slice(0, 3).join(" ") || "Fahrzeug";

/**
 * Called after every save. Only acts once a buyer is entered.
 * @returns {Promise<{ vehicleId: string, vehicleName: string } | null>}
 */
export async function applyPrivateSale({ doc, user, session = null }) {
  const d = doc.data || {};
  const buyer = d.buyer || {};
  const car = d.car || {};
  if (!s(buyer.name)) return null;

  const opts = session ? { session } : {};
  const vin = normVin(car.vin);
  const name = [s(car.maker), s(car.type)].filter(Boolean).join(" ");
  const date = isoDate(d.dateSeller) || isoDate(d.dateBuyer) || berlinDay();

  let file = doc.vehicleId ? await Vehicle.findById(doc.vehicleId, null, opts) : null;
  if (!file && (vin || doc.adId)) file = await findVehicle({ vin, adId: doc.adId }, session);
  if (!file) {
    if (!vin && !name) return null;
    [file] = await Vehicle.create(
      [{ name: name || "Fahrzeug", vin: vin.length === 17 ? vin : "", adId: doc.adId || "", firstRegistration: s(car.firstRegistration), mileage: Number(s(car.mileage).replace(/\D/g, "")) || null, phase: "verkauft", inStockSince: date }],
      opts,
    );
  }

  const customer = await upsertCustomer(
    { name: s(buyer.name), street: s(buyer.street), zip: s(buyer.zip), city: s(buyer.city), phone: s(buyer.phone), email: "", idNumber: s(buyer.idNumber) },
    session,
    user,
  );

  // this contract's own sale (also when an older save lost the link, e.g. before a server restart)
  const same =
    file.sale &&
    (String(file.sale.privateContractId || "") === String(doc._id) ||
      (!file.sale.contractId && !file.sale.privateContractId && file.sale.contractNumber === "Privatvertrag"));
  if (file.sale && !same) {
    const old = typeof file.sale.toObject === "function" ? file.sale.toObject() : file.sale;
    file.saleHistory.push(old);
  }
  file.sale = {
    contractId: null,
    privateContractId: doc._id,
    contractNumber: "Privatvertrag",
    customerId: customer?._id || null,
    buyerName: s(buyer.name),
    buyerPhone: s(buyer.phone),
    buyerAddress: buyerAddress(buyer),
    soldAt: date,
    handedOverAt: same ? file.sale.handedOverAt || "" : "",
    warrantyUntil: "",
    keyNumber: (same && file.sale.keyNumber) || file.keyNumber || "",
    manual: false,
  };
  file.phase = "verkauft";
  await file.save(opts);
  doc.vehicleId = file._id;
  if (customer?._id) doc.customerId = customer._id;

  // special agreements → tasks of the car (once, like the normal contract)
  const items = s(d.special)
    .split(/[;\n]+/)
    .map(s)
    .filter(Boolean)
    .slice(0, 10);
  if (items.length && !(await Task.exists({ privateContractId: doc._id }).session(session))) {
    const day = berlinDay();
    const last = await Task.findOne({ day }, null, opts).sort({ sort: -1 }).select("sort");
    let sort = (last?.sort ?? -1) + 1;
    await Task.create(
      items.map((t) => ({
        title: `${carShort(file.name || name)}: ${t}`.slice(0, 200),
        day,
        category: "fahrzeug",
        sort: sort++,
        createdBy: userLabel(user),
        vehicleId: file._id,
        privateContractId: doc._id,
      })),
      { ...opts, ordered: true },
    );
  }

  clearSoldCache();
  return { vehicleId: String(file._id), vehicleName: file.name || name };
}

/** Private contract deleted → the car is available again, its open tasks go away. */
export async function undoPrivateSale(id, session = null, vehicleId = null) {
  const opts = session ? { session } : {};
  const or = [{ "sale.privateContractId": id }];
  if (vehicleId) or.push({ _id: vehicleId, "sale.contractId": null, "sale.privateContractId": null, "sale.contractNumber": "Privatvertrag" });
  const files = await Vehicle.find({ $or: or }, null, opts);
  for (const file of files) {
    file.sale = null;
    file.phase = "platz";
    await file.save(opts);
  }
  await Task.deleteMany({ privateContractId: id, status: "open" }, opts);
  if (files.length) clearSoldCache();
  return files.length;
}
