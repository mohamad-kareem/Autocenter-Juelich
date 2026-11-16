import { notFound } from "next/navigation";
import ContractView from "../ContractView";
import { requirePageUser, safe } from "@/lib/pageUser";
import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import Vehicle from "@/app/models/Vehicle";
import { isId, serializeContract } from "@/lib/salesServer";

export async function generateMetadata() {
  return { title: "Kaufvertrag", robots: { index: false, follow: false } };
}

export default async function ContractPage({ params }) {
  const user = await requirePageUser();
  const { id } = await params;
  if (!isId(id)) notFound();
  const data = await safe(async () => {
    await dbConnect();
    const doc = await Contract.findById(id).lean();
    if (!doc) return null;
    const vehicle = doc.vehicleId ? await Vehicle.findById(doc.vehicleId).select("phase sale keyNumber").lean() : null;
    return {
      contract: serializeContract(doc),
      vehicleSoldHere: Boolean(vehicle?.sale && String(vehicle.sale.contractId) === String(doc._id)),
      handedOverAt: vehicle?.sale?.handedOverAt || "",
    };
  }, null);
  if (!data) notFound();
  return <ContractView {...data} isAdmin={user.role === "admin"} />;
}
