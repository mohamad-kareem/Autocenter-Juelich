import AbholungenClient from "./AbholungenClient";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Abholungen", robots: { index: false, follow: false } };

export default async function AbholungenPage() {
  await requirePageUser();
  return <AbholungenClient />;
}
