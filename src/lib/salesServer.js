// Server-only logic of the selling part. Every sale is one MongoDB transaction:
// number + customer + vehicle file + tasks + contract are saved together or not at all.

import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import Counter from "@/app/models/Counter";
import Customer from "@/app/models/Customer";
import Vehicle from "@/app/models/Vehicle";
import Task from "@/app/models/Task";
import { COMPANY } from "@/lib/company";
import { prettyBrand, shortTitle } from "@/lib/cars";
import {
  FUEL_DE,
  GEARBOX_DE,
  PAYMENT_KEYS,
  addMonthsDay,
  berlinDay,
  buyerAddress,
  DAY_RE,
  formatContractNumber,
  contractSeqOf,
  mentionsTuev,
  isEmail,
  isPhone,
  normEmail,
  normPhone,
  normVin,
  parseEuro,
  parseMonth,
  str,
  vehicleWarnings,
} from "@/lib/sales";

export class SaleError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const isId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));
const oid = (v) => (isId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const userLabel = (user) => user?.name || user?.email || "Team";

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */

/** Cleans the contract form. `strict` = checks needed for a final contract. */
export function readContractInput(body = {}, { strict = false } = {}) {
  const b = body.buyer || {};
  const v = body.vehicle || {};
  const h = body.handover || {};
  const total = parseEuro(body.total) ?? 0;
  const deposit = Math.min(parseEuro(body.deposit) ?? 0, total || Infinity);
  const mileage = parseEuro(String(v.mileage ?? "").replace(/\./g, ""));

  const input = {
    date: DAY_RE.test(String(body.date || "")) ? body.date : berlinDay(),
    buyer: {
      name: str(b.name, 120),
      street: str(b.street, 120),
      zip: str(b.zip, 10),
      city: str(b.city, 80),
      phone: str(b.phone, 40),
      email: normEmail(b.email).slice(0, 120),
      idNumber: str(b.idNumber, 40),
    },
    vehicle: {
      name: str(v.name, 160),
      vin: normVin(v.vin).slice(0, 17),
      firstRegistration: str(v.firstRegistration, 20),
      mileage: mileage == null ? null : Math.round(mileage),
      fuel: str(v.fuel, 40),
      power: str(v.power, 40),
      gearbox: str(v.gearbox, 40),
      internalNumber: str(v.internalNumber, 40),
      adId: str(v.adId, 40),
    },
    warranty: body.warranty === "none" ? "none" : "12m",
    agreements: (Array.isArray(body.agreements) ? body.agreements : [])
      .map((a) => str(a, 200))
      .filter(Boolean)
      .slice(0, 30),
    otherInfo: str(body.otherInfo, 600),
    handover: {
      brief: Boolean(h.brief),
      schein: Boolean(h.schein),
      tuevUntil: parseMonth(h.tuevUntil),
      keyCount: Math.max(0, Math.min(9, Number.parseInt(h.keyCount, 10) || 0)),
      sendLater: Boolean(h.sendLater),
    },
    total,
    deposit,
    paymentMethod: PAYMENT_KEYS.includes(body.paymentMethod) ? body.paymentMethod : "cash",
    vehicleId: isId(body.vehicleId) ? String(body.vehicleId) : "",
    customerId: isId(body.customerId) ? String(body.customerId) : "",
  };

  if (strict) {
    const missing = [];
    if (!input.buyer.name) missing.push("Name des Käufers");
    if (!input.buyer.phone) missing.push("Telefon des Käufers");
    if (!input.vehicle.name) missing.push("Fahrzeug");
    if (!(input.total > 0)) missing.push("Gesamtpreis");
    if (missing.length) throw new SaleError(`Bitte ausfüllen: ${missing.join(", ")}.`, 400, { missing });
    if (!isPhone(input.buyer.phone)) throw new SaleError("Die Telefonnummer darf nur Zahlen, Leerzeichen, „/“ und „-“ enthalten.", 400);
    if (input.buyer.email && !isEmail(input.buyer.email)) throw new SaleError("Bitte eine gültige E-Mail-Adresse eingeben (z. B. name@beispiel.de).", 400);
    if (input.vehicle.vin && input.vehicle.vin.length !== 17) {
      throw new SaleError("Die FIN muss 17 Zeichen haben.", 400);
    }
  }
  return input;
}

/** Contract fields without the reference ids (those are set explicitly). */
function contractFields(input) {
  const fields = { ...input };
  delete fields.vehicleId;
  delete fields.customerId;
  return fields;
}

/* ------------------------------------------------------------------ */
/* mobile.de ad → vehicle data                                         */
/* ------------------------------------------------------------------ */

export function adToVehicle(ad) {
  if (!ad) return null;
  const make = prettyBrand(ad.make);
  let model = String(ad.modelDescription || ad.model || "").split("*")[0].trim();
  if (make && model.toUpperCase().startsWith(make.toUpperCase())) model = model.slice(make.length).trim();
  const fr = String(ad.firstRegistration || "");
  const gi = String(ad.generalInspection || "");
  const kw = Number(ad.power || 0);
  const price = ad?.price?.consumerPriceGross ?? ad?.price?.dealerPriceGross ?? null;
  return {
    name: [make, shortTitle(model, 5)].filter(Boolean).join(" "),
    vin: normVin(ad.vin || ""),
    adId: String(ad.mobileAdId || ""),
    internalNumber: str(ad.internalNumber, 40),
    firstRegistration: fr.length === 6 ? `${fr.slice(4, 6)}/${fr.slice(0, 4)}` : "",
    mileage: typeof ad.mileage === "number" ? ad.mileage : null,
    fuel: FUEL_DE[ad.fuel] || "",
    power: kw ? `${kw} kW (${Math.round(kw * 1.35962)} PS)` : "",
    gearbox: GEARBOX_DE[ad.gearbox] || "",
    price: price != null ? Number(String(price).replace(",", ".")) : null,
    tuevUntil: gi.length === 6 ? `${gi.slice(0, 4)}-${gi.slice(4, 6)}` : "",
    owners: Number.isInteger(ad.numberOfPreviousOwners) ? ad.numberOfPreviousOwners : null,
  };
}

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */

/** Vehicle file by FIN first, then by ad id or explicit id. */
export async function findVehicle({ vin, adId, vehicleId } = {}, session = null) {
  const v = normVin(vin);
  const opts = session ? { session } : {};
  if (v) {
    const byVin = await Vehicle.findOne({ vin: v }, null, opts);
    if (byVin) return byVin;
  }
  if (isId(vehicleId)) {
    const byId = await Vehicle.findById(vehicleId, null, opts);
    if (byId) return byId;
  }
  if (adId) {
    const byAd = await Vehicle.findOne({ adId: String(adId) }, null, opts);
    if (byAd && (!v || !byAd.vin || byAd.vin === v)) return byAd;
  }
  return null;
}

/** Existing customer with the same phone or e-mail (merged records are skipped). */
export async function findCustomerMatch({ phone, email }, session = null, excludeId = null) {
  const or = [];
  const p = normPhone(phone);
  const e = normEmail(email);
  if (p.length >= 6) or.push({ phoneNorm: p });
  if (e) or.push({ email: e });
  if (!or.length) return null;
  const filter = { mergedInto: null, $or: or };
  if (excludeId) filter._id = { $ne: excludeId };
  return Customer.findOne(filter, null, session ? { session } : {});
}

export async function upsertCustomer(buyer, session, user, preferredId = "") {
  let doc = null;
  if (isId(preferredId)) doc = await Customer.findOne({ _id: preferredId, mergedInto: null }, null, { session });
  if (!doc) doc = await findCustomerMatch(buyer, session);
  const fields = {
    name: buyer.name,
    street: buyer.street,
    zip: buyer.zip,
    city: buyer.city,
    phone: buyer.phone,
    phoneNorm: normPhone(buyer.phone),
    email: normEmail(buyer.email),
    idNumber: buyer.idNumber,
  };
  if (doc) {
    // newest contract wins, but never wipe known data with empty fields
    for (const [k, val] of Object.entries(fields)) if (val) doc[k] = val;
    await doc.save({ session });
    return doc;
  }
  const [created] = await Customer.create([{ ...fields, source: "vertrag", createdBy: userLabel(user) }], { session });
  return created;
}

/* ------------------------------------------------------------------ */
/* Transactions                                                        */
/* ------------------------------------------------------------------ */

/**
 * Runs `work(session)` in a transaction. On a standalone MongoDB (local
 * development without replica set) it falls back to running without one.
 */
export async function inTransaction(work) {
  await dbConnect();
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const msg = String(err?.message || "");
    if (err?.code === 20 || /Transaction numbers are only allowed|replica set/i.test(msg)) {
      console.warn("SALES: MongoDB without replica set – running without transaction.");
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

/** Make sure the year's counter exists before the transaction (avoids a race on the first sale of a year). */
async function ensureCounter(year) {
  await dbConnect();
  await Counter.updateOne({ _id: `${COMPANY.key}-${year}` }, { $setOnInsert: { seq: 0 } }, { upsert: true }).catch(() => null);
}

/** Next contract number of the year – atomic, inside the sale transaction. Given-back numbers come first. */
async function nextNumber(year, session) {
  const reused = await Counter.findOneAndUpdate(
    { _id: `${COMPANY.key}-${year}`, "free.0": { $exists: true } },
    { $pop: { free: -1 } },
    { new: false, session },
  );
  if (reused?.free?.length) {
    const seq = reused.free[0];
    return { year, seq, number: formatContractNumber(year, seq) };
  }
  const counter = await Counter.findOneAndUpdate(
    { _id: `${COMPANY.key}-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session },
  );
  return { year, seq: counter.seq, number: formatContractNumber(year, counter.seq) };
}

/** Give a contract number back so the next contract gets it. */
async function releaseNumber(contract, session) {
  if (!contract.seq || !contract.year) return;
  await Counter.updateOne(
    { _id: `${COMPANY.key}-${contract.year}` },
    { $push: { free: { $each: [contract.seq], $sort: 1 } } },
    { upsert: true, session },
  );
}

const carShort = (name) => shortTitle(name, 3) || "Fahrzeug";

async function createAgreementTasks({ agreements, vehicle, contract, day, session, user, addTuev }) {
  const titles = [...agreements];
  if (addTuev) titles.push("Neuer TÜV/AU");
  if (!titles.length) return 0;
  const last = await Task.findOne({ day }, null, { session }).sort({ sort: -1 }).select("sort");
  let sort = (last?.sort ?? -1) + 1;
  await Task.create(
    titles.map((t) => ({
      title: `${carShort(contract.vehicle?.name || vehicle?.name)}: ${t}`.slice(0, 200),
      day,
      category: "fahrzeug",
      sort: sort++,
      createdBy: userLabel(user),
      vehicleId: vehicle?._id || null,
      contractId: contract._id,
    })),
    { session, ordered: true },
  );
  return titles.length;
}

function saleFromContract(contract, customer, vehicle) {
  return {
    contractId: contract._id,
    contractNumber: contract.number,
    customerId: customer?._id || null,
    buyerName: contract.buyer.name,
    buyerPhone: contract.buyer.phone,
    buyerAddress: buyerAddress(contract.buyer),
    soldAt: contract.date,
    handedOverAt: "",
    warrantyUntil: contract.warranty === "12m" ? addMonthsDay(contract.date, 12) : "",
    keyNumber: vehicle?.keyNumber || "",
    manual: false,
  };
}

/** Move the current sale into the history (used when sold again / cancelled). */
function archiveSale(vehicle, extra = {}) {
  if (!vehicle.sale) return;
  const old = typeof vehicle.sale.toObject === "function" ? vehicle.sale.toObject() : vehicle.sale;
  vehicle.saleHistory.push({ ...old, ...extra });
  vehicle.sale = null;
}

/**
 * Saves a final contract: number, customer, vehicle file "Verkauft",
 * tasks – all or nothing. `draftId` finalises an existing draft.
 */
export async function createSale({ body, user, draftId = "" }) {
  const input = readContractInput(body, { strict: true });
  await ensureCounter(Number(input.date.slice(0, 4)));

  return inTransaction(async (session) => {
    let draft = null;
    if (draftId) {
      draft = await Contract.findById(draftId, null, { session });
      if (!draft) throw new SaleError("Entwurf nicht gefunden.", 404);
      if (draft.status !== "draft") throw new SaleError("Dieser Vertrag ist bereits gespeichert.", 409);
    }

    const vehicle = await findVehicle(
      { vin: input.vehicle.vin, adId: input.vehicle.adId, vehicleId: input.vehicleId },
      session,
    );
    const warnings = vehicleWarnings(vehicle ? vehicle.toObject() : null, { hasVin: Boolean(input.vehicle.vin) });
    if (warnings.length && !body.confirmWarnings) {
      throw new SaleError("Bitte die Hinweise zum Fahrzeug bestätigen.", 409, { warnings });
    }

    const year = Number(input.date.slice(0, 4));
    const { seq, number } = await nextNumber(year, session);
    const customer = await upsertCustomer(input.buyer, session, user, input.customerId);

    const contract = draft || new Contract({ createdBy: userLabel(user), createdById: String(user?.userId || "") });
    contract.set({
      ...contractFields(input),
      company: COMPANY.key,
      number,
      year,
      seq,
      status: "active",
      customerId: customer._id,
    });

    // Vehicle file: create one when missing, otherwise mark as sold
    let file = vehicle;
    if (!file) {
      [file] = await Vehicle.create(
        [
          {
            ...input.vehicle,
            phase: "verkauft",
            keyCount: input.handover.keyCount,
            tuevUntil: input.handover.tuevUntil,
            inStockSince: input.date,
          },
        ],
        { session },
      );
    } else {
      for (const k of ["vin", "name", "internalNumber", "firstRegistration", "fuel", "power", "gearbox", "adId"]) {
        if (!file[k] && input.vehicle[k]) file[k] = input.vehicle[k];
      }
      if (input.vehicle.mileage != null) file.mileage = input.vehicle.mileage;
    }
    if (file.sale) archiveSale(file);
    contract.vehicleId = file._id;
    await contract.save({ session });

    file.sale = saleFromContract(contract, customer, file);
    file.phase = "verkauft";
    await file.save({ session });

    const needsTuev =
      !mentionsTuev(input.agreements) &&
      warnings.some((w) => w.code === "tuev_failed" || w.code === "tuev_expired" || w.code === "tuev_due");
    await createAgreementTasks({
      agreements: input.agreements,
      vehicle: file,
      contract,
      day: berlinDay(),
      session,
      user,
      addTuev: needsTuev,
    });

    return contract;
  });
}

/** Draft: no number, no side effects. */
export async function saveDraft({ body, user, draftId = "" }) {
  const input = readContractInput(body);
  await dbConnect();
  let doc = draftId ? await Contract.findById(draftId) : null;
  if (draftId && !doc) throw new SaleError("Entwurf nicht gefunden.", 404);
  if (doc && doc.status !== "draft") throw new SaleError("Nur Entwürfe können so gespeichert werden.", 409);
  if (!doc) doc = new Contract({ status: "draft", createdBy: userLabel(user), createdById: String(user?.userId || "") });
  doc.set({ ...contractFields(input), vehicleId: input.vehicleId || null, customerId: input.customerId || null, status: "draft" });
  await doc.save();
  return doc;
}

/* ------------------------------ correct ------------------------------ */

const DIFF_FIELDS = [
  ["date", "Datum"],
  ["buyer.name", "Käufer"],
  ["buyer.street", "Straße"],
  ["buyer.zip", "PLZ"],
  ["buyer.city", "Ort"],
  ["buyer.phone", "Telefon"],
  ["buyer.email", "E-Mail"],
  ["buyer.idNumber", "Ausweis-Nr."],
  ["vehicle.name", "Fahrzeug"],
  ["vehicle.vin", "FIN"],
  ["vehicle.firstRegistration", "Erstzulassung"],
  ["vehicle.mileage", "Kilometerstand"],
  ["vehicle.fuel", "Kraftstoff"],
  ["vehicle.power", "Leistung"],
  ["vehicle.gearbox", "Getriebe"],
  ["vehicle.internalNumber", "Fahrzeug-Nr."],
  ["warranty", "Gewährleistung"],
  ["agreements", "Besondere Vereinbarungen"],
  ["otherInfo", "Sonstige Informationen"],
  ["handover.brief", "Kfz-Brief"],
  ["handover.schein", "Kfz-Schein"],
  ["handover.tuevUntil", "TÜV bis"],
  ["handover.keyCount", "Schlüssel"],
  ["handover.sendLater", "Papiere werden zugeschickt"],
  ["total", "Gesamtpreis"],
  ["deposit", "Anzahlung"],
  ["paymentMethod", "Zahlungsart"],
];

const pick = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
const show = (v) => (Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v));

export function diffContract(before, after) {
  return DIFF_FIELDS.map(([path, label]) => ({ field: label, from: show(pick(before, path)), to: show(pick(after, path)) })).filter(
    (c) => c.from !== c.to,
  );
}

/** Admin correction of a saved contract. Customer and vehicle file follow. */
export async function correctContract({ id, body, user }) {
  const input = readContractInput(body, { strict: true });

  return inTransaction(async (session) => {
    const contract = await Contract.findById(id, null, { session });
    if (!contract) throw new SaleError("Vertrag nicht gefunden.", 404);
    if (contract.status === "draft") throw new SaleError("Entwürfe werden normal gespeichert.", 409);

    const before = contract.toObject();
    const changes = diffContract(before, input);
    if (!changes.length) return contract;

    contract.set(contractFields(input));
    contract.log.push({ by: userLabel(user), action: "Korrigiert", changes });

    const buyerChanged = changes.some((c) => DIFF_FIELDS.find(([p, l]) => l === c.field && p.startsWith("buyer.")));
    if (buyerChanged && contract.customerId) {
      const customer = await Customer.findById(contract.customerId, null, { session });
      if (customer) {
        customer.set({ ...input.buyer, phoneNorm: normPhone(input.buyer.phone), email: normEmail(input.buyer.email) });
        await customer.save({ session });
      }
    }

    const file = contract.vehicleId ? await Vehicle.findById(contract.vehicleId, null, { session }) : null;
    if (file) {
      for (const k of ["name", "vin", "firstRegistration", "mileage", "fuel", "power", "gearbox", "internalNumber"]) {
        if (input.vehicle[k] !== undefined && input.vehicle[k] !== "") file[k] = input.vehicle[k];
      }
      if (file.sale && String(file.sale.contractId) === String(contract._id)) {
        file.sale.contractNumber = contract.number;
        file.sale.buyerName = input.buyer.name;
        file.sale.buyerPhone = input.buyer.phone;
        file.sale.buyerAddress = buyerAddress(input.buyer);
        file.sale.soldAt = input.date;
        file.sale.warrantyUntil = input.warranty === "12m" ? addMonthsDay(input.date, 12) : "";
      }
      await file.save({ session });
    }

    // Agreements: new ones become tasks, removed ones lose their open task
    const old = before.agreements || [];
    const added = input.agreements.filter((a) => !old.includes(a));
    const removed = old.filter((a) => !input.agreements.includes(a));
    if (removed.length) {
      const rx = (r) => new RegExp(`: ${String(r).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
      await Task.deleteMany({ contractId: contract._id, status: "open", title: { $in: removed.map(rx) } }, { session });
    }
    if (added.length) {
      await createAgreementTasks({ agreements: added, vehicle: file, contract, day: berlinDay(), session, user });
    }

    await contract.save({ session });
    return contract;
  });
}

/** Admin: cancel. Number stays; optionally the car becomes available again. */
export async function cancelContract({ id, reason, makeAvailable, freeNumber = false, user }) {
  return inTransaction(async (session) => {
    const contract = await Contract.findById(id, null, { session });
    if (!contract) throw new SaleError("Vertrag nicht gefunden.", 404);
    if (contract.status !== "active") throw new SaleError("Nur gespeicherte Verträge können storniert werden.", 409);

    contract.status = "cancelled";
    contract.cancelledAt = new Date();
    contract.cancelledBy = userLabel(user);
    contract.cancelReason = str(reason, 300);
    contract.log.push({
      by: userLabel(user),
      action: "Storniert",
      changes: [
        { field: "Fahrzeug wieder verfügbar", from: "", to: makeAvailable ? "Ja" : "Nein" },
        { field: "Nummer", from: contract.number, to: freeNumber ? "wieder freigegeben" : "behalten" },
      ],
    });
    if (freeNumber && contract.seq) {
      await releaseNumber(contract, session);
      contract.formerNumber = contract.number;
      contract.number = "";
      contract.seq = null;
    }
    await contract.save({ session });

    if (makeAvailable && contract.vehicleId) {
      const file = await Vehicle.findById(contract.vehicleId, null, { session });
      if (file?.sale && String(file.sale.contractId) === String(contract._id)) {
        if (!file.keyNumber && file.sale.keyNumber && !file.sale.handedOverAt) file.keyNumber = file.sale.keyNumber;
        archiveSale(file, { cancelledAt: berlinDay() });
        file.phase = "platz";
        await file.save({ session });
      }
      await Task.deleteMany({ contractId: contract._id, status: "open" }, { session });
    }
    return contract;
  });
}

/* ------------------------- vehicle file actions ------------------------- */

/** Sold without a contract in the system ("Als verkauft markieren"). */
export async function markSoldManually({ vehicle, buyerName, buyerPhone, date, user }) {
  return inTransaction(async (session) => {
    const file = await Vehicle.findById(vehicle._id, null, { session });
    if (!file) throw new SaleError("Fahrzeugakte nicht gefunden.", 404);
    const day = DAY_RE.test(String(date || "")) ? date : berlinDay();
    let customer = null;
    if (str(buyerName)) {
      customer = await upsertCustomer({ name: str(buyerName, 120), phone: str(buyerPhone, 40) }, session, user);
    }
    if (file.sale) archiveSale(file);
    file.sale = {
      contractId: null,
      contractNumber: "",
      customerId: customer?._id || null,
      buyerName: str(buyerName, 120),
      buyerPhone: str(buyerPhone, 40),
      buyerAddress: "",
      soldAt: day,
      handedOverAt: "",
      warrantyUntil: addMonthsDay(day, 12),
      keyNumber: file.keyNumber || "",
      manual: true,
    };
    file.phase = "verkauft";
    await file.save({ session });
    return file;
  });
}

/** "Wieder verfügbar" – sale goes to the history, car back on the lot. */
export async function markAvailable({ vehicleId }) {
  await dbConnect();
  const file = await Vehicle.findById(vehicleId);
  if (!file) throw new SaleError("Fahrzeugakte nicht gefunden.", 404);
  if (file.sale?.contractId) {
    const c = await Contract.findById(file.sale.contractId).select("status number").lean();
    if (c?.status === "active") {
      throw new SaleError(`Zu diesem Fahrzeug gibt es den Vertrag ${c.number}. Bitte den Vertrag stornieren.`, 409);
    }
  }
  if (file.sale && !file.keyNumber && file.sale.keyNumber && !file.sale.handedOverAt) file.keyNumber = file.sale.keyNumber;
  archiveSale(file, { cancelledAt: berlinDay() });
  if (file.phase === "verkauft") file.phase = "platz";
  await file.save();
  return file;
}

/** "Übergeben": handover date, key number becomes free, card leaves the dashboard. */
export async function handOver({ vehicleId }) {
  await dbConnect();
  const file = await Vehicle.findById(vehicleId);
  if (!file?.sale) throw new SaleError("Dieses Fahrzeug ist nicht verkauft.", 409);
  if (file.sale.handedOverAt) return file;
  file.sale.handedOverAt = berlinDay();
  file.sale.keyNumber = file.keyNumber || file.sale.keyNumber || "";
  file.keyNumber = "";
  await file.save();
  return file;
}

/** Website / vehicle-file lookup by ad: creates the file from the ad when needed. */
export async function ensureVehicleFromAd(adData) {
  await dbConnect();
  const existing = await findVehicle({ vin: adData.vin, adId: adData.adId });
  if (existing) return existing;
  return Vehicle.create({ ...adData, phase: "platz", inStockSince: berlinDay() });
}

/**
 * Admin: undo a cancellation. The contract gets its number back (or the next
 * free one if it was reused meanwhile) and the car is marked as sold again.
 */
export async function uncancelContract({ id, user }) {
  const pre = await (async () => {
    await dbConnect();
    return Contract.findById(id).select("date").lean();
  })();
  if (pre?.date) await ensureCounter(Number(pre.date.slice(0, 4)));

  return inTransaction(async (session) => {
    const contract = await Contract.findById(id, null, { session });
    if (!contract) throw new SaleError("Vertrag nicht gefunden.", 404);
    if (contract.status !== "cancelled") throw new SaleError("Dieser Vertrag ist nicht storniert.", 409);

    // the car must not be sold to someone else in the meantime
    const file = contract.vehicleId ? await Vehicle.findById(contract.vehicleId, null, { session }) : null;
    if (file?.sale && String(file.sale.contractId || "") !== String(contract._id)) {
      throw new SaleError(
        `Das Fahrzeug ist inzwischen ${file.sale.buyerName ? `an ${file.sale.buyerName} ` : ""}verkauft. Storno kann nicht aufgehoben werden.`,
        409,
      );
    }

    // number: keep it, take the given-back one again, or the next free number
    const changes = [];
    if (!contract.number) {
      const year = contract.year || Number(contract.date.slice(0, 4));
      const former = contract.formerNumber;
      const formerSeq = contractSeqOf(former, year);
      const pulled = formerSeq
        ? await Counter.findOneAndUpdate({ _id: `${COMPANY.key}-${year}`, free: formerSeq }, { $pull: { free: formerSeq } }, { session })
        : null;
      const next = pulled ? { seq: formerSeq, number: formatContractNumber(year, formerSeq) } : await nextNumber(year, session);
      contract.year = year;
      contract.seq = next.seq;
      contract.number = next.number;
      contract.formerNumber = "";
      changes.push({ field: "Nummer", from: former || "", to: next.number });
    }

    contract.status = "active";
    contract.cancelledAt = null;
    contract.cancelledBy = "";
    contract.cancelReason = "";
    contract.log.push({ by: userLabel(user), action: "Storno aufgehoben", changes });
    await contract.save({ session });

    // car sold again (restores the handover date if it was already handed over)
    if (file && !file.sale) {
      const idx = file.saleHistory.map((h) => String(h.contractId || "")).lastIndexOf(String(contract._id));
      const old = idx >= 0 ? file.saleHistory[idx] : null;
      if (idx >= 0) file.saleHistory.splice(idx, 1);
      file.sale = { ...saleFromContract(contract, { _id: contract.customerId }, file), handedOverAt: old?.handedOverAt || "" };
      file.phase = "verkauft";
      await file.save({ session });
    } else if (file?.sale) {
      file.sale.contractNumber = contract.number;
      await file.save({ session });
    }

    // agreements without a task get one again
    if (contract.agreements.length && file) {
      const existing = await Task.find({ contractId: contract._id }, null, { session }).select("title").lean();
      const missing = contract.agreements.filter((a) => !existing.some((t) => String(t.title).endsWith(`: ${a}`)));
      if (missing.length) await createAgreementTasks({ agreements: missing, vehicle: file, contract, day: berlinDay(), session, user });
    }
    return contract;
  });
}

/**
 * Admin: delete a contract completely. Optionally the number is given back
 * and the car becomes available again. Open tasks of the contract are removed.
 */
export async function deleteContract({ id, freeNumber = false, makeAvailable = true }) {
  return inTransaction(async (session) => {
    const contract = await Contract.findById(id, null, { session });
    if (!contract) throw new SaleError("Vertrag nicht gefunden.", 404);

    if (contract.vehicleId) {
      const file = await Vehicle.findById(contract.vehicleId, null, { session });
      if (file?.sale && String(file.sale.contractId) === String(contract._id)) {
        if (makeAvailable) {
          if (!file.keyNumber && file.sale.keyNumber && !file.sale.handedOverAt) file.keyNumber = file.sale.keyNumber;
          file.sale = null;
          file.phase = "platz";
        } else {
          // car stays sold, just without a contract
          file.sale.contractId = null;
          file.sale.contractNumber = "";
          file.sale.manual = true;
        }
        await file.save({ session });
      }
    }
    await Task.deleteMany({ contractId: contract._id, status: "open" }, { session });
    if (freeNumber) await releaseNumber(contract, session);
    await Contract.deleteOne({ _id: contract._id }, { session });
    return contract;
  });
}

/** Admin: set the next contract number of a year (e.g. continue after paper contracts). */
export async function setNextNumber({ year, next }) {
  await dbConnect();
  const n = Number(next);
  if (!Number.isInteger(n) || n < 1 || n > 99999) throw new SaleError("Ungültige Nummer.", 400);
  const last = await Contract.findOne({ company: COMPANY.key, year, seq: { $gt: 0 } }).sort({ seq: -1 }).select("seq").lean();
  if (last && n <= last.seq) {
    throw new SaleError(`Die Nummer muss größer als ${formatContractNumber(year, last.seq)} sein.`, 409);
  }
  await Counter.updateOne({ _id: `${COMPANY.key}-${year}` }, { $set: { seq: n - 1, free: [] } }, { upsert: true });
  return formatContractNumber(year, n);
}

export async function peekNextNumber(year) {
  await dbConnect();
  const c = await Counter.findById(`${COMPANY.key}-${year}`).lean();
  return formatContractNumber(year, c?.free?.length ? Math.min(...c.free) : (c?.seq || 0) + 1);
}

export { oid };

/* ------------------------------------------------------------------ */
/* Serialisers (Mongo → plain JSON)                                    */
/* ------------------------------------------------------------------ */

const iso = (d) => (d ? new Date(d).toISOString() : null);
const idStr = (v) => (v ? String(v) : "");

function plainSale(s) {
  if (!s) return null;
  return {
    contractId: idStr(s.contractId),
    privateContractId: idStr(s.privateContractId),
    contractNumber: s.contractNumber || "",
    customerId: idStr(s.customerId),
    buyerName: s.buyerName || "",
    buyerPhone: s.buyerPhone || "",
    buyerAddress: s.buyerAddress || "",
    soldAt: s.soldAt || "",
    handedOverAt: s.handedOverAt || "",
    warrantyUntil: s.warrantyUntil || "",
    keyNumber: s.keyNumber || "",
    manual: Boolean(s.manual),
    cancelledAt: s.cancelledAt || "",
  };
}

export function serializeContract(doc) {
  if (!doc) return null;
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: String(d._id),
    number: d.number || "",
    formerNumber: d.formerNumber || "",
    year: d.year || null,
    status: d.status,
    date: d.date,
    buyer: { name: "", street: "", zip: "", city: "", phone: "", email: "", idNumber: "", ...(d.buyer || {}) },
    customerId: idStr(d.customerId),
    vehicle: { name: "", vin: "", firstRegistration: "", mileage: null, fuel: "", power: "", gearbox: "", internalNumber: "", adId: "", ...(d.vehicle || {}) },
    vehicleId: idStr(d.vehicleId),
    warranty: d.warranty || "12m",
    agreements: d.agreements || [],
    otherInfo: d.otherInfo || "",
    handover: { brief: true, schein: true, tuevUntil: "", keyCount: 2, sendLater: false, ...(d.handover || {}) },
    total: Number(d.total || 0),
    deposit: Number(d.deposit || 0),
    paymentMethod: d.paymentMethod || "cash",
    paid: Boolean(d.paid),
    paidAt: d.paidAt || "",
    cancelledAt: iso(d.cancelledAt),
    cancelledBy: d.cancelledBy || "",
    cancelReason: d.cancelReason || "",
    archived: Boolean(d.archived),
    archivedAt: iso(d.archivedAt),
    archivedBy: d.archivedBy || "",
    createdBy: d.createdBy || "",
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
    log: (d.log || []).map((l) => ({ at: iso(l.at), by: l.by || "", action: l.action || "", changes: (l.changes || []).map((c) => ({ field: c.field, from: c.from, to: c.to })) })),
  };
}

/** Lean row for lists */
export function contractRow(d) {
  return {
    _id: String(d._id),
    number: d.number || "",
    formerNumber: d.formerNumber || "",
    status: d.status,
    date: d.date,
    buyerName: d.buyer?.name || "",
    buyerPhone: d.buyer?.phone || "",
    vehicleName: d.vehicle?.name || "",
    vin: d.vehicle?.vin || "",
    total: Number(d.total || 0),
    deposit: Number(d.deposit || 0),
    paid: Boolean(d.paid),
    paidAt: d.paidAt || "",
    paymentMethod: d.paymentMethod || "cash",
  };
}

export function serializeVehicle(doc) {
  if (!doc) return null;
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: String(d._id),
    vin: d.vin || "",
    adId: d.adId || "",
    name: d.name || "",
    internalNumber: d.internalNumber || "",
    firstRegistration: d.firstRegistration || "",
    mileage: d.mileage ?? null,
    fuel: d.fuel || "",
    power: d.power || "",
    gearbox: d.gearbox || "",
    price: d.price ?? null,
    keyNumber: d.keyNumber || "",
    keyCount: d.keyCount ?? 0,
    keyNote: d.keyNote || "",
    keyColor: d.keyColor || "#000000",
    owners: d.owners ?? null,
    phase: d.phase || "platz",
    tuevStatus: d.tuevStatus || "",
    tuevUntil: d.tuevUntil || "",
    tankEmpty: Boolean(d.tankEmpty),
    redPlate: d.redPlate || "",
    inStockSince: d.inStockSince || (d.createdAt ? new Date(d.createdAt).toISOString().slice(0, 10) : ""),
    notes: d.notes || "",
    hasRegistrationPhoto: Boolean(d.hasRegistrationPhoto),
    purchaseDate: d.purchaseDate || "",
    redPlateUse: Boolean(d.redPlateUse),
    redPlates: (d.redPlates || []).map((r) => ({ plateId: String(r.plateId), nr: r.nr ?? null })),
    sale: plainSale(d.sale),
    saleHistory: (d.saleHistory || []).map(plainSale),
    claims: (d.claims || []).map((c) => ({
      _id: String(c._id),
      date: c.date || "",
      what: c.what || "",
      where: c.where || "",
      cost: Number(c.cost || 0),
      createdBy: c.createdBy || "",
    })),
    updatedAt: iso(d.updatedAt),
  };
}

export function serializeCustomer(doc) {
  if (!doc) return null;
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: String(d._id),
    name: d.name || "",
    street: d.street || "",
    zip: d.zip || "",
    city: d.city || "",
    phone: d.phone || "",
    email: d.email || "",
    idNumber: d.idNumber || "",
    notes: d.notes || "",
    source: d.source || "vertrag",
    createdAt: iso(d.createdAt),
  };
}

/** JSON error response helper for API routes */
export function errorResponse(err, fallback = "Aktion fehlgeschlagen.") {
  if (err instanceof SaleError) {
    return Response.json({ error: err.message, ...err.extra }, { status: err.status });
  }
  if (err?.code === 11000) {
    return Response.json({ error: "Dieser Eintrag existiert bereits (FIN oder Nummer doppelt)." }, { status: 409 });
  }
  console.error("SALES_ERROR:", err?.message || err);
  return Response.json({ error: fallback }, { status: 500 });
}
