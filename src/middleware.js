import { NextResponse } from "next/server";

export function middleware() {
  const target = process.env.CARVIO_URL || "https://carvio-auto-management.vercel.app";
  return NextResponse.redirect(new URL("/", target));
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/schluessel/:path*", "/systemlog/:path*"],
};
