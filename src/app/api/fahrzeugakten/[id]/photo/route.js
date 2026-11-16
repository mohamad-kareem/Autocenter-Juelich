export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import VehicleFile from "@/app/models/VehicleFile";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, isId } from "@/lib/salesServer";

const MAX_BYTES = 12 * 1024 * 1024;

async function optimize(buffer) {
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(buffer, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    const pipe = meta.width && meta.width > 2000 ? img.resize({ width: 2000 }) : img;
    return { data: await pipe.webp({ quality: 82 }).toBuffer(), contentType: "image/webp" };
  } catch {
    return { data: buffer, contentType: "image/jpeg" };
  }
}

/** GET – photo of the registration document (staff only) */
export async function GET(req, { params }) {
  if (!(await getStaffUser())) return new Response("Nicht angemeldet.", { status: 401 });
  const { id } = await params;
  if (!isId(id)) return new Response("Ungültige ID.", { status: 400 });
  try {
    await dbConnect();
    const file = await VehicleFile.findOne({ vehicle: id, kind: "registration" }).sort({ createdAt: -1 }).lean();
    if (!file) return new Response("Kein Foto.", { status: 404 });
    return new Response(file.data.buffer ? Buffer.from(file.data.buffer) : file.data, {
      headers: { "Content-Type": file.contentType, "Cache-Control": "private, max-age=60" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST multipart { photo } – replaces the registration photo */
export async function POST(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    const form = await req.formData();
    const file = form.get("photo");
    if (!file || typeof file === "string") return Response.json({ error: "Bitte ein Foto wählen." }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: "Das Foto ist zu groß (max. 12 MB)." }, { status: 400 });
    if (!String(file.type || "").startsWith("image/")) return Response.json({ error: "Nur Bilder sind erlaubt." }, { status: 400 });
    await dbConnect();
    const vehicle = await Vehicle.findById(id);
    if (!vehicle) return Response.json({ error: "Fahrzeugakte nicht gefunden." }, { status: 404 });
    const { data, contentType } = await optimize(Buffer.from(await file.arrayBuffer()));
    await VehicleFile.deleteMany({ vehicle: vehicle._id, kind: "registration" });
    await VehicleFile.create({ vehicle: vehicle._id, kind: "registration", data, contentType });
    vehicle.hasRegistrationPhoto = true;
    await vehicle.save();
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Foto konnte nicht gespeichert werden.");
  }
}

/** PATCH { rotate: 90 | -90 } – turns the stored photo (Schein was photographed sideways / upside down) */
export async function PATCH(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const angle = Number(body.rotate);
  if (![90, -90, 180].includes(angle)) return Response.json({ error: "Ungültige Drehung." }, { status: 400 });
  try {
    await dbConnect();
    const file = await VehicleFile.findOne({ vehicle: id, kind: "registration" }).sort({ createdAt: -1 });
    if (!file) return Response.json({ error: "Kein Fahrzeugschein hinterlegt." }, { status: 404 });
    const sharp = (await import("sharp")).default;
    const input = file.data.buffer ? Buffer.from(file.data.buffer) : file.data;
    file.data = await sharp(input, { failOn: "none" }).rotate(angle).webp({ quality: 90 }).toBuffer();
    file.contentType = "image/webp";
    await file.save();
    await Vehicle.updateOne({ _id: id }, { $currentDate: { updatedAt: true } });
    return Response.json({ ok: true, version: Date.now() });
  } catch (err) {
    return errorResponse(err, "Foto konnte nicht gedreht werden.");
  }
}

export async function DELETE(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    await VehicleFile.deleteMany({ vehicle: id, kind: "registration" });
    await Vehicle.updateOne({ _id: id }, { $set: { hasRegistrationPhoto: false } });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
