export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { adToVehicle, errorResponse, findVehicle } from "@/lib/salesServer";
import { fetchSellerAds } from "@/lib/mobilede";
import { berlinDay } from "@/lib/sales";

/** POST – creates a vehicle file for every website ad that has none yet; refreshes price/km of unsold ones. */
export async function POST() {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    const ads = await fetchSellerAds();
    await dbConnect();
    let created = 0;
    let updated = 0;
    for (const ad of ads) {
      const data = adToVehicle(ad);
      if (!data?.adId) continue;
      const existing = await findVehicle({ vin: data.vin, adId: data.adId });
      if (!existing) {
        await Vehicle.create({ ...data, phase: "platz", inStockSince: berlinDay() });
        created++;
      } else if (existing.phase !== "verkauft") {
        existing.adId = data.adId;
        if (data.price != null) existing.price = data.price;
        if (data.mileage != null) existing.mileage = data.mileage;
        if (existing.owners == null && data.owners != null) existing.owners = data.owners;
        for (const k of ["vin", "internalNumber", "firstRegistration", "fuel", "power", "gearbox", "tuevUntil"]) {
          if (!existing[k] && data[k]) existing[k] = data[k];
        }
        if (existing.isModified()) {
          await existing.save();
          updated++;
        }
      }
    }
    return Response.json({ created, updated, total: ads.length });
  } catch (err) {
    return errorResponse(err, "Import von mobile.de fehlgeschlagen.");
  }
}
