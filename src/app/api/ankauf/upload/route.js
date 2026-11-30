import sharp from "sharp";
import { cloudinaryConfigured, uploadAnkaufPhoto } from "@/lib/cloudinary";
import { guardWebsiteForm, readWebsiteBody } from "@/lib/websiteForms";

export const runtime = "nodejs";

export async function POST(request) {
  const blocked = guardWebsiteForm(request, "photos", 40);
  if (blocked) return blocked;
  if (!cloudinaryConfigured()) {
    return Response.json({ error: "Foto-Upload ist gerade nicht verfügbar. Bitte versuchen Sie es später erneut oder senden Sie das Formular ohne Fotos." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (Number(request.headers.get("content-length")) > 4 * 1024 * 1024) {
    return Response.json({ error: "Ein Foto ist zu groß (max. 3 MB)." }, { status: 413 });
  }
  try {
    const bytes = await readWebsiteBody(request, 4 * 1024 * 1024);
    const form = await new Response(bytes, { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
    if (form.get("website")) return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
    const file = form.get("photo");
    if (!file || typeof file.arrayBuffer !== "function" || !file.size || file.size > 3 * 1024 * 1024) {
      return Response.json({ error: "Bitte ein Foto mit maximal 3 MB auswählen." }, { status: 400 });
    }
    let data;
    try {
      data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    } catch {
      return Response.json({ error: "Dieses Foto konnte nicht gelesen werden. Bitte JPG, PNG oder WebP verwenden." }, { status: 422 });
    }
    const url = await uploadAnkaufPhoto(data);
    return Response.json({ url }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Response) return error;
    return Response.json({ error: "Das Foto konnte nicht hochgeladen werden. Bitte erneut versuchen." }, { status: 503 });
  }
}
