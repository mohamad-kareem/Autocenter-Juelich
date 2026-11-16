import { notFound } from "next/navigation";
import PrivateContractForm from "../../PrivateContractForm";
import { requirePageUser, safe } from "@/lib/pageUser";
import { isId } from "@/lib/salesServer";
import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import { privateForm } from "@/lib/privateContract";

export const metadata = { title: "Privatvertrag bearbeiten", robots: { index: false, follow: false } };

export default async function EditPrivateContractPage({ params }) {
  await requirePageUser();
  const { id } = await params;
  if (!isId(id)) notFound();
  const doc = await safe(async () => {
    await dbConnect();
    return PrivateContract.findById(id).select("data vehicleId adId").lean();
  }, null);
  if (!doc) notFound();
  return (
    <PrivateContractForm
      initial={privateForm(doc.data)}
      contractId={String(doc._id)}
      vehicleId={doc.vehicleId ? String(doc.vehicleId) : ""}
      adId={doc.adId || ""}
    />
  );
}
