import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

export async function middleware(request) {
  const token = request.cookies.get("token")?.value;
  const { pathname } = request.nextUrl;

  const decoded = token ? await verifyToken(token) : null;

  const isLoginPage = pathname.startsWith("/login");
  const isTaskApi =
    pathname.startsWith("/api/tasks") ||
    pathname.startsWith("/api/messages") ||
    pathname.startsWith("/api/vertraege") ||
    pathname.startsWith("/api/kunden") ||
    pathname.startsWith("/api/fahrzeugakten") ||
    pathname.startsWith("/api/abholungen") ||
    pathname.startsWith("/api/rotkennzeichen") ||
    pathname.startsWith("/api/schluessel");
  const isDashboardPage = pathname.startsWith("/dashboard") || pathname.startsWith("/schluessel");
  const isAdminOnlyPage =
    pathname.startsWith("/dashboard/register") ||
    pathname.startsWith("/dashboard/startseite") ||
    pathname.startsWith("/dashboard/zeiterfassung") ||
    pathname.startsWith("/dashboard/archiv") ||
    pathname.startsWith("/api/auth/register") ||
    pathname.startsWith("/api/time/records");

  if (isTaskApi && !decoded) {
    return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  if (isDashboardPage && !decoded) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (isAdminOnlyPage && decoded?.role !== "admin") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (isLoginPage && decoded) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/api/auth/register",
    "/api/time/:path*",
    "/api/messages/:path*",
    "/api/tasks/:path*",
    "/api/vertraege/:path*",
    "/api/kunden/:path*",
    "/api/fahrzeugakten/:path*",
    "/api/abholungen/:path*",
    "/api/rotkennzeichen/:path*",
    "/schluessel",
    "/api/schluessel/:path*",
  ],
};
