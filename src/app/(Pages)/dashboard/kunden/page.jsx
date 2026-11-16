import { Suspense } from "react";
import KundenClient from "./KundenClient";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Kunden", robots: { index: false, follow: false } };

export default async function KundenPage() {
  await requirePageUser();
  return (
    <Suspense fallback={null}>
      <KundenClient />
    </Suspense>
  );
}
