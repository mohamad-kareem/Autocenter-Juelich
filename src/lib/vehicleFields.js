// Editable fields of a vehicle file (shared by create and update).

import { PHASE_KEYS, DAY_RE, normVin, parseEuro, parseMonth, str } from "@/lib/sales";
import { SaleError } from "@/lib/salesServer";

export function readVehicleFields(b = {}) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  for (const [k, max] of [
    ["name", 160],
    ["internalNumber", 40],
    ["firstRegistration", 20],
    ["fuel", 40],
    ["power", 40],
    ["gearbox", 40],
    ["keyNumber", 20],
    ["keyNote", 200],
    ["redPlate", 30],
    ["notes", 2000],
    ["adId", 40],
  ]) {
    if (has(k)) out[k] = str(b[k], max);
  }
  if (has("vin")) {
    out.vin = normVin(b.vin);
    if (out.vin && out.vin.length !== 17) throw new SaleError("Die FIN muss 17 Zeichen haben.", 400);
  }
  if (has("mileage")) {
    const n = parseEuro(String(b.mileage ?? "").replace(/\./g, ""));
    out.mileage = n == null ? null : Math.round(n);
  }
  if (has("price")) out.price = parseEuro(b.price);
  if (has("owners")) {
    const n = Number.parseInt(String(b.owners ?? "").trim(), 10);
    out.owners = Number.isFinite(n) && n >= 0 && n <= 20 ? n : null;
  }
  if (has("keyColor")) out.keyColor = /^#[0-9a-f]{6}$/i.test(String(b.keyColor || "")) ? String(b.keyColor).toLowerCase() : "#000000";
  if (has("keyCount")) out.keyCount = Math.max(0, Math.min(9, Number.parseInt(b.keyCount, 10) || 0));
  if (has("phase") && PHASE_KEYS.includes(b.phase)) out.phase = b.phase;
  if (has("tuevStatus") && ["", "ok", "due", "failed"].includes(b.tuevStatus)) out.tuevStatus = b.tuevStatus;
  if (has("tuevUntil")) out.tuevUntil = parseMonth(b.tuevUntil);
  if (has("tankEmpty")) out.tankEmpty = Boolean(b.tankEmpty);
  if (has("purchaseDate") && (b.purchaseDate === "" || DAY_RE.test(String(b.purchaseDate)))) out.purchaseDate = b.purchaseDate;
  if (has("inStockSince") && (b.inStockSince === "" || DAY_RE.test(String(b.inStockSince)))) out.inStockSince = b.inStockSince;
  return out;
}
