import { notFound } from "next/navigation";
import PrivateContractView from "../PrivateContractView";
import { requirePageUser, safe } from "@/lib/pageUser";
import { isId } from "@/lib/salesServer";
import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import Vehicle from "@/app/models/Vehicle";
import { serializePrivate } from "@/lib/privateContract";

export const metadata = { title: "Privatvertrag", robots: { index: false, follow: false } };

export default async function PrivateContractPage({ params }) {
  await requirePageUser();
  const { id } = await params;
  if (!isId(id)) notFound();
  const data = await safe(async () => {
    await dbConnect();
    const doc = await PrivateContract.findById(id).lean();
    if (!doc) return null;
    const vehicle = doc.vehicleId ? await Vehicle.findById(doc.vehicleId).select("sale").lean() : null;
    return {
      contract: serializePrivate(doc),
      vehicleSoldHere: Boolean(vehicle?.sale && String(vehicle.sale.privateContractId || "") === String(doc._id)),
      handedOverAt: vehicle?.sale?.handedOverAt || "",
    };
  }, null);
  if (!data) notFound();
  return <PrivateContractView {...data} />;
}
