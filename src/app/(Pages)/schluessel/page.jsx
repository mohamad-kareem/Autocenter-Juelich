import SchluesselBoard from "./SchluesselBoard";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Schlüssel", robots: { index: false, follow: false } };

/** Key board screen – full screen, outside the dashboard frame. */
export default async function SchluesselPage() {
  await requirePageUser();
  return <SchluesselBoard />;
}
