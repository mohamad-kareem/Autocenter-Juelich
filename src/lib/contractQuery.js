// Filters shared by the contract list, the archive and the export.

import { berlinDay } from "@/lib/sales";

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const currentYear = () => Number(berlinDay().slice(0, 4));

/**
 * Kaufverträge = current year, not archived by hand.
 * Archiv      = past years + contracts archived by hand.
 * @param {URLSearchParams} sp  scope=year|archive, year, tab, q, month
 * @returns {{ base: object, tabs: Record<string, object>, tab: string, year: number|null, scope: string }}
 */
export function buildContractFilter(sp) {
  const scope = sp.get("scope") === "archive" ? "archive" : "year";
  const cy = currentYear();
  let year = Number.parseInt(sp.get("year") || "", 10);
  if (scope === "year") year = cy;
  else if (!(year > 2000 && year <= cy)) year = null;

  const base = {};
  if (scope === "archive") {
    if (year === cy) base.archived = true;
    else if (year) base.year = year;
    else base.$and = [{ $or: [{ year: { $lt: cy } }, { archived: true }] }];
  }

  const month = Number.parseInt(sp.get("month") || "", 10);
  if (month >= 1 && month <= 12) {
    const y = year || cy;
    base.date = { $regex: `^${y}-${String(month).padStart(2, "0")}-` };
  }

  const q = String(sp.get("q") || "").trim().slice(0, 80);
  if (q) {
    const rx = { $regex: esc(q), $options: "i" };
    const rxCompact = { $regex: esc(q.replace(/\s+/g, "").toUpperCase()), $options: "i" };
    base.$or = [
      { number: rx },
      { formerNumber: rx },
      { "buyer.name": rx },
      { "buyer.phone": rx },
      { "buyer.email": rx },
      { "buyer.city": rx },
      { "vehicle.name": rx },
      { "vehicle.vin": rxCompact },
      { "vehicle.internalNumber": rx },
    ];
  }

  const saved = scope === "year" ? { ...base, year: cy, archived: { $ne: true } } : base;
  const tabs = {
    all: { ...saved, status: { $in: ["active", "cancelled"] } },
    open: { ...saved, status: "active", paid: false },
    cancelled: { ...saved, status: "cancelled" },
  };

  const wanted = sp.get("tab");
  const tab = Object.hasOwn(tabs, wanted) ? wanted : "all";
  return { base, tabs, tab, year, scope };
}

/**
 * Private contracts (TÜV-SÜD-Formular) for the "Privat" tab – same year / month / search rules.
 * @param {URLSearchParams} sp
 */
export function buildPrivateFilter(sp) {
  const cy = currentYear();
  const archive = sp.get("scope") === "archive";
  const y = Number.parseInt(sp.get("year") || "", 10);
  const year = archive ? (y > 2000 && y <= cy ? y : null) : cy;
  const f = {};
  if (year) f.year = year;
  else f.year = { $lt: cy };
  const month = Number.parseInt(sp.get("month") || "", 10);
  if (month >= 1 && month <= 12) f.date = { $regex: `^${year || cy}-${String(month).padStart(2, "0")}-` };
  const q = String(sp.get("q") || "").trim().slice(0, 80);
  if (q) {
    const rx = { $regex: esc(q), $options: "i" };
    f.$or = [{ sellerName: rx }, { buyerName: rx }, { vehicleName: rx }, { vin: { $regex: esc(q.replace(/\s+/g, "").toUpperCase()), $options: "i" } }];
  }
  return f;
}
