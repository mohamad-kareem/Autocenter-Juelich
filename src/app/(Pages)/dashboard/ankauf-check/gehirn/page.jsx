import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import GehirnClient from "./GehirnClient";

export const metadata = {
  title: "Ankauf-Gehirn",
  robots: { index: false, follow: false },
};

export default async function GehirnPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const user = token ? await verifyToken(token) : null;
  if (!user) redirect("/login");
  return <GehirnClient isAdmin={user.role === "admin"} />;
}
