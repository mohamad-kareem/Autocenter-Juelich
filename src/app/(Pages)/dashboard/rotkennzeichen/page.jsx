import RotkennzeichenClient from "./RotkennzeichenClient";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Rote Kennzeichen", robots: { index: false, follow: false } };

export default async function RotkennzeichenPage() {
  await requirePageUser();
  return <RotkennzeichenClient />;
}
