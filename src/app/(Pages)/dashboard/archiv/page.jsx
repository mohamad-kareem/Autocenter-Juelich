import { Suspense } from "react";
import ContractList from "../vertraege/ContractList";
import { requirePageUser, safe } from "@/lib/pageUser";
import { currentYear } from "@/lib/contractQuery";
import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";

export const metadata = { title: "Archiv", robots: { index: false, follow: false } };

/** Contracts of past years + contracts archived by hand – admin only. */
export default async function ArchivePage() {
  await requirePageUser({ admin: true });
  const cy = currentYear();
  const years = await safe(async () => {
    await dbConnect();
    const [ys, hasCurrent] = await Promise.all([
      Contract.distinct("year", { year: { $lt: cy, $gt: 2000 } }),
      Contract.exists({ year: cy, archived: true }),
    ]);
    return [...(hasCurrent ? [cy] : []), ...ys.sort((a, b) => b - a)];
  }, []);
  return (
    <Suspense fallback={null}>
      <ContractList scope="archive" years={years.length ? years : [cy - 1]} isAdmin />
    </Suspense>
  );
}
