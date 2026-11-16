import { Suspense } from "react";
import ContractList from "./ContractList";
import { requirePageUser } from "@/lib/pageUser";
import { currentYear } from "@/lib/contractQuery";

export const metadata = { title: "Kaufverträge", robots: { index: false, follow: false } };

export default async function ContractsPage() {
  const user = await requirePageUser();
  return (
    <Suspense fallback={null}>
      <ContractList scope="year" year={currentYear()} isAdmin={user.role === "admin"} />
    </Suspense>
  );
}
