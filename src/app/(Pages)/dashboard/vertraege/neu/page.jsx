import ContractForm from "../ContractForm";
import { requirePageUser, safe } from "@/lib/pageUser";
import { fetchSingleAd } from "@/lib/mobilede";
import { adToVehicle, findVehicle, peekNextNumber, serializeVehicle } from "@/lib/salesServer";
import dbConnect from "@/lib/mongodb";
import { berlinDay } from "@/lib/sales";
import { currentYear } from "@/lib/contractQuery";

export const metadata = { title: "Neuer Kaufvertrag", robots: { index: false, follow: false } };

/** /dashboard/vertraege/neu?ad=<mobile.de id> | ?fahrzeug=<vehicle file id> */
export default async function NewContractPage({ searchParams }) {
  await requirePageUser();
  const sp = await searchParams;
  const adId = typeof sp?.ad === "string" ? sp.ad : "";
  const vehicleId = typeof sp?.fahrzeug === "string" ? sp.fahrzeug : "";

  const adData = adId ? await safe(async () => adToVehicle(await fetchSingleAd(adId)), null, 6000) : null;
  const file = await safe(
    async () => {
      if (!adData && !vehicleId) return null;
      await dbConnect();
      const doc = await findVehicle({ vin: adData?.vin, adId: adData?.adId || adId, vehicleId });
      return doc ? serializeVehicle(doc) : null;
    },
    null,
  );
  const nextNumber = await safe(() => peekNextNumber(currentYear()), "");

  const v = adData || file || {};
  const initial = {
    date: berlinDay(),
    vehicle: {
      name: v.name || "",
      vin: v.vin || file?.vin || "",
      firstRegistration: v.firstRegistration || "",
      mileage: v.mileage ?? null,
      fuel: v.fuel || "",
      power: v.power || "",
      gearbox: v.gearbox || "",
      internalNumber: v.internalNumber || file?.internalNumber || "",
      adId: adData?.adId || file?.adId || adId || "",
    },
    vehicleId: file?._id || "",
    handover: {
      brief: true,
      schein: true,
      sendLater: false,
      keyCount: file?.keyCount ?? 2,
      tuevUntil: file?.tuevUntil || adData?.tuevUntil || "",
    },
    total: adData?.price ?? file?.price ?? 0,
    deposit: 0,
    warranty: "12m",
    paymentMethod: "cash",
  };

  return (
    <ContractForm
      initial={initial}
      mode="new"
      nextNumber={nextNumber}
      ad={adData ? { price: adData.price, mileage: adData.mileage } : null}
    />
  );
}
