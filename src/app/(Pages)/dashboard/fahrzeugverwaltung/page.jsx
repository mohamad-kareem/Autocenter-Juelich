import { Suspense } from "react";
import FahrzeugverwaltungClient from "./FahrzeugverwaltungClient";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Fahrzeugverwaltung", robots: { index: false, follow: false } };

export default async function FahrzeugverwaltungPage() {
  await requirePageUser();
  return (
    <Suspense fallback={null}>
      <FahrzeugverwaltungClient />
    </Suspense>
  );
}
