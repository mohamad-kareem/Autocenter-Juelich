export const runtime = "nodejs";

import { getAdminUser, getStaffUser } from "@/lib/messages";
import { errorResponse, peekNextNumber, setNextNumber } from "@/lib/salesServer";
import { currentYear } from "@/lib/contractQuery";

/** GET – next contract number of the current year (preview) */
export async function GET() {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    return Response.json({ next: await peekNextNumber(currentYear()) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** PUT { next } – admin: continue the sequence (e.g. after paper contracts) */
export async function PUT(req) {
  if (!(await getAdminUser())) return Response.json({ error: "Nur für Administratoren." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  try {
    return Response.json({ next: await setNextNumber({ year: currentYear(), next: body?.next }) });
  } catch (err) {
    return errorResponse(err);
  }
}
