export const runtime = "nodejs";

import { sendToCarvio } from "@/lib/carvio";
import { guardWebsiteForm, readWebsiteJson } from "@/lib/websiteForms";
import { SITE } from "@/lib/site";

export async function POST(request) {
  const blocked = guardWebsiteForm(request, "contact");
  if (blocked) return blocked;
  let body;
  try { body = await readWebsiteJson(request); } catch (error) { return error; }
  if (body.website) return Response.json({ ok: true });
  if (body.agreement !== true) return Response.json({ error: "Datenschutz muss bestätigt werden." }, { status: 400 });
  const vehicleId = typeof body.vehicleId === "string" ? body.vehicleId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "";
  return sendToCarvio("anfragen", {
    name: body.name,
    email: typeof body.email === "string" ? body.email.trim().toLowerCase() : body.email,
    phone: body.phone,
    subject: body.subject,
    message: body.message,
    appointment: body.appointment ?? null,
    vehicle: body.vehicle ? { name: body.vehicle, url: vehicleId ? SITE.url + "/fahrzeuge/" + vehicleId : "" } : null,
  });
}
