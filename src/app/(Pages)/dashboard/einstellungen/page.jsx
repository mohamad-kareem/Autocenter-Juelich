import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import EinstellungenClient from "./EinstellungenClient";
import { safe } from "@/lib/pageUser";
import { DEFAULT_LOCATION, getCompanyLocation } from "@/lib/travel";

export const metadata = {
  title: "Einstellungen",
  robots: { index: false, follow: false },
};

export default async function EinstellungenPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const user = token ? await verifyToken(token) : null;

  if (!user) redirect("/login");
  const companyLocation = await safe(() => getCompanyLocation(), DEFAULT_LOCATION);

  return (
    <EinstellungenClient
      isAdmin={user.role === "admin"}
      user={{ name: user.name || "", email: user.email || "", role: user.role || "user", companyLocation }}
    />
  );
}
