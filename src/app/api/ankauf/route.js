export const runtime = "nodejs";
export const maxDuration = 60;

import { MAX_TRADEIN_PHOTOS } from "@/lib/tradeInOptions";
import { sendToCarvio } from "@/lib/carvio";
import { guardWebsiteForm, readWebsiteJson } from "@/lib/websiteForms";
import { isAnkaufPhotoUrl } from "@/lib/cloudinary";

const positive = (value) => value === "" || value == null || Number(value) === 0 ? null : Number(value);

export async function POST(request) {
  const blocked = guardWebsiteForm(request, "ankauf");
  if (blocked) return blocked;
  let body;
  try { body = await readWebsiteJson(request); } catch (error) { return error; }
  if (body.website) return Response.json({ ok: true });
  if (body.consent !== true) return Response.json({ error: "Bitte bestätigen Sie die Datenschutzerklärung." }, { status: 400 });
  const photos = body.photos ?? [];
  if (!Array.isArray(photos) || photos.length > MAX_TRADEIN_PHOTOS || photos.some((url) => !isAnkaufPhotoUrl(url))) {
    return Response.json({ error: "Bitte höchstens 8 zuvor hochgeladene Fotos senden.", field: "photos" }, { status: 422 });
  }
  const accidents = { ja: "yes", nein: "no", unbekannt: "unknown" };
  return sendToCarvio("ankauf", {
    brand: body.brand,
    model: body.model,
    firstRegistration: body.year == null ? "" : String(body.year),
    mileage: positive(body.mileage),
    fuel: body.fuel,
    gearbox: body.gearbox,
    powerPs: positive(body.power),
    condition: body.condition,
    accidentFree: accidents[body.accidentFree] ?? null,
    tuvUntil: body.tuev,
    askingPrice: positive(body.askingPrice),
    description: body.description,
    seller: { name: body.name, email: typeof body.email === "string" ? body.email.trim().toLowerCase() : body.email, phone: body.phone, zip: body.zip },
    photos,
  });
}
