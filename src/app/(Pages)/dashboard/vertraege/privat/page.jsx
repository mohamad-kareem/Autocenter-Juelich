import { redirect } from "next/navigation";
import PrivateContractForm from "./PrivateContractForm";
import { requirePageUser, safe } from "@/lib/pageUser";
import { fetchSingleAd } from "@/lib/mobilede";
import { adToVehicle, findVehicle, isId, serializeVehicle } from "@/lib/salesServer";
import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import { privateForm } from "@/lib/privateContract";

export const metadata = { title: "Privater Kaufvertrag", robots: { index: false, follow: false } };

/**
 * New private contract (TÜV-SÜD-Formular)
 * /dashboard/vertraege/privat            – empty form
 * /dashboard/vertraege/privat?fahrzeug=… – car data from the vehicle file
 * /dashboard/vertraege/privat?ad=…       – car data from the mobile.de ad
 * A car that already has a private contract opens that one (view page).
 */
export default async function NewPrivateContractPage({ searchParams }) {
  await requirePageUser();
  const sp = await searchParams;
  const one = (k) => (typeof sp?.[k] === "string" ? sp[k] : "");
  const id = one("id");
  if (isId(id)) redirect(`/dashboard/vertraege/privat/${id}`); // old links
  const adId = one("ad");
  const vehicleId = one("fahrzeug");

  const loaded = await safe(
    async () => {
      if (!adId && !vehicleId) return null;
      await dbConnect();
      const ad = adId ? await safe(async () => adToVehicle(await fetchSingleAd(adId)), null, 6000) : null;
      const fileDoc = await findVehicle({ vin: ad?.vin, adId: ad?.adId || adId, vehicleId });
      const file = fileDoc ? serializeVehicle(fileDoc) : null;
      const or = [file?._id ? { vehicleId: file._id } : null, adId ? { adId } : null].filter(Boolean);
      const existing = or.length ? await PrivateContract.findOne({ $or: or }).sort({ createdAt: -1 }).select("_id").lean() : null;
      if (existing) return { existingId: String(existing._id) };
      const has = (v) => v != null && v !== "";
      const car = Object.fromEntries(["name", "vin", "firstRegistration", "tuevUntil", "mileage", "owners", "price"].map((k) => [k, has(ad?.[k]) ? ad[k] : file?.[k]]));
      return { car, vehicleId: file?._id || "", adId: ad?.adId || file?.adId || adId };
    },
    null,
    8000,
  );
  if (loaded?.existingId) redirect(`/dashboard/vertraege/privat/${loaded.existingId}`);

  return <PrivateContractForm initial={privateForm(null, loaded?.car || {})} vehicleId={loaded?.vehicleId || ""} adId={loaded?.adId || ""} />;
}
