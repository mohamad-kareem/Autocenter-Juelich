import BestaetigungClient from "./BestaetigungClient";
import { requirePageUser } from "@/lib/pageUser";

export const metadata = { title: "Ankauf bestätigen", robots: { index: false, follow: false } };

export default async function AnkaufBestaetigungPage() {
  const user = await requirePageUser();
  return <BestaetigungClient staffName={user.name || ""} />;
}
