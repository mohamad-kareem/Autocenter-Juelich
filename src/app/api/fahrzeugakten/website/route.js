export const runtime = "nodejs";

import { getStaffUser } from "@/lib/messages";
import {
  SaleError,
  adToVehicle,
  ensureVehicleFromAd,
  errorResponse,
  markAvailable,
  markSoldManually,
  serializeVehicle,
} from "@/lib/salesServer";
import { fetchSingleAd } from "@/lib/mobilede";
import { clearSoldCache } from "@/lib/soldCars";
import { str } from "@/lib/sales";

/** POST /api/fahrzeugakten/website – { adId, action: "status"|"sold"|"available", buyerName?, buyerPhone?, date? } */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const adId = str(body.adId, 40);
  if (!adId) return Response.json({ error: "Anzeige fehlt." }, { status: 400 });

  try {
    const ad = await fetchSingleAd(adId).catch(() => null);
    const data = ad ? adToVehicle(ad) : { adId, name: str(body.name, 160) || `Anzeige ${adId}` };
    let file = await ensureVehicleFromAd(data);

    if (body.action === "sold") {
      if (!str(body.buyerName)) throw new SaleError("Bitte den Käufer angeben.", 400);
      file = await markSoldManually({ vehicle: file, buyerName: body.buyerName, buyerPhone: body.buyerPhone, date: body.date, user });
      clearSoldCache();
    } else if (body.action === "available") {
      file = await markAvailable({ vehicleId: file._id });
      clearSoldCache();
    }
    return Response.json({ vehicle: serializeVehicle(file) });
  } catch (err) {
    return errorResponse(err, "Aktion fehlgeschlagen.");
  }
}
