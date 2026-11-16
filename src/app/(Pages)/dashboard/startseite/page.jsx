import { redirect } from "next/navigation";

// merged into "Einstellungen"
export default function Page() {
  redirect("/dashboard/einstellungen#startseite");
}
