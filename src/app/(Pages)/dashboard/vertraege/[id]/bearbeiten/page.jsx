import { notFound } from "next/navigation";
import ContractForm from "../../ContractForm";
import { requirePageUser, safe } from "@/lib/pageUser";
import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import { isId, peekNextNumber, serializeContract } from "@/lib/salesServer";
import { currentYear } from "@/lib/contractQuery";

export const metadata = { title: "Kaufvertrag bearbeiten", robots: { index: false, follow: false } };

/** Drafts: everyone continues them. Saved contracts: admins correct them. */
export default async function EditContractPage({ params }) {
  await requirePageUser();
  const { id } = await params;
  if (!isId(id)) notFound();
  const contract = await safe(async () => {
    await dbConnect();
    return serializeContract(await Contract.findById(id).lean());
  }, null);
  if (!contract) notFound();


  const nextNumber = contract.status === "draft" ? await safe(() => peekNextNumber(currentYear()), "") : "";
  return (
    <ContractForm
      initial={contract}
      mode={contract.status === "draft" ? "draft" : "correct"}
      contractId={contract._id}
      number={contract.number || contract.formerNumber}
      nextNumber={nextNumber}
    />
  );
}
