import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import AnkaufCheckClient from "./AnkaufCheckClient";

export const metadata = {
  title: "Ankauf-Check",
  robots: { index: false, follow: false },
};

export default async function AnkaufCheckPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const user = token ? await verifyToken(token) : null;
  if (!user) redirect("/login");

  return (
    <Suspense fallback={null}>
      <AnkaufCheckClient />
    </Suspense>
  );
}
