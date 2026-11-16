import MarketObservation from "@/app/models/MarketObservation";
import dbConnect from "@/lib/mongodb";
import { vehicleIdentity } from "@/lib/vehicleIdentity";

export async function loadMarketHistory(vehicle, now = new Date()) {
  const modelKey = vehicleIdentity(vehicle).key;
  if (!modelKey) return [];
  await dbConnect();
  const recent = new Date(now.getTime() - 30 * 86400000);
  const rows = await MarketObservation.aggregate([
    { $match: { modelKey, observedAt: { $gte: recent } } },
    { $sort: { observedAt: -1 } },
    { $group: { _id: "$listing.key", listing: { $first: "$listing" }, observedAt: { $first: "$observedAt" } } },
    { $sort: { observedAt: -1 } },
    { $limit: 500 },
  ]);
  return rows.map(({ listing, observedAt }) => ({ ...listing, origin: "archive", observedAt }));
}

export async function saveMarketHistory(comps, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const operations = comps.filter((row) => row.origin === "live").flatMap((row) => {
    const modelKey = vehicleIdentity(row).key;
    if (!modelKey) return [];
    const { origin, observedAt, weight, close, drivetrainMatch, ...listing } = row;
    return [{
      updateOne: {
        filter: { _id: `${row.key}:${day}` },
        update: { $setOnInsert: { modelKey, listing, observedAt: now } },
        upsert: true,
      },
    }];
  });
  if (!operations.length) return;
  await dbConnect();
  await MarketObservation.bulkWrite(operations, { ordered: false });
}
