// Which website cars are sold? Read from the vehicle files (phase "Verkauft").
// Cached for 30 s and never blocks the website when the database is slow.

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import { normVin } from "@/lib/sales";
import { toCardCar } from "@/lib/cars";

let cache = { at: 0, adIds: new Set(), vins: new Set() };

export function clearSoldCache() {
  cache = { at: 0, adIds: new Set(), vins: new Set() };
}

export async function getSoldLookup() {
  if (Date.now() - cache.at < 30_000) return cache;
  const work = (async () => {
    await dbConnect();
    const docs = await Vehicle.find({ phase: "verkauft" }).select("adId vin").maxTimeMS(1500).lean();
    cache = {
      at: Date.now(),
      adIds: new Set(docs.map((d) => d.adId).filter(Boolean)),
      vins: new Set(docs.map((d) => d.vin).filter(Boolean)),
    };
    return cache;
  })().catch(() => cache);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cache), 2000));
  return Promise.race([work, timeout]);
}

/** true when the mobile.de ad (or its FIN) belongs to a sold vehicle file */
export function isSold(lookup, { id, vin }) {
  return Boolean((id && lookup.adIds.has(String(id))) || (vin && lookup.vins.has(normVin(vin))));
}

/** mobile.de cars → card objects with the `sold` flag from the vehicle files */
export async function toCardCarsWithSold(rawCars) {
  const lookup = await getSoldLookup();
  return rawCars.map((c) => ({ ...toCardCar(c), sold: isSold(lookup, { id: c.id, vin: c.raw?.vin }) }));
}
