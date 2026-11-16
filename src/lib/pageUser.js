import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";

/** Logged-in staff member for dashboard pages (redirects to /login otherwise). */
export async function requirePageUser({ admin = false } = {}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const user = token ? await verifyToken(token) : null;
  if (!user?.userId) redirect("/login");
  if (admin && user.role !== "admin") redirect("/dashboard");
  return user;
}

/** Never let a slow or offline database block a page. */
export async function safe(factory, fallback, ms = 3500) {
  const timeout = new Promise((resolve) => setTimeout(() => resolve(fallback), ms));
  const work = (async () => factory())().catch((err) => {
    console.error("PAGE_DATA_ERROR:", err?.message || err);
    return fallback;
  });
  return Promise.race([work, timeout]);
}
