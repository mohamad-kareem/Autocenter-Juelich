export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { isId } from "@/lib/salesServer";
import { privateFileName, renderPrivateContractPdf } from "@/lib/privatePdf";

const clip = (v, n = 160) => String(v ?? "").slice(0, n);

/** keeps only known fields, as strings / booleans */
function clean(b = {}) {
  const obj = (o, keys, n) => Object.fromEntries(keys.map((k) => [k, clip(o?.[k], n)]));
  const flags = (o, keys) => Object.fromEntries(keys.map((k) => [k, Boolean(o?.[k])]));
  return {
    seller: obj(b.seller, ["name", "zip", "city", "street", "phone"]),
    buyer: obj(b.buyer, ["name", "zip", "city", "street", "phone", "idNumber"]),
    car: obj(b.car, ["maker", "type", "plate", "firstRegistration", "zb2", "vin", "nextHu", "mileage", "owners", "extras"], 240),
    price: Number(String(b.price ?? "").replace(/\./g, "").replace(",", ".")) || null,
    priceWords: clip(b.priceWords, 200),
    guarantees: {
      ...flags(b.guarantees, ["notCommercial", "accidentFree", "noOtherDamage", "onlyDamages", "originalEngine", "exchangeEngine", "engineKmCheck", "kmCorrect", "ownersCorrect"]),
      damagesText: clip(b.guarantees?.damagesText, 240),
      engineKm: clip(b.guarantees?.engineKm, 20),
    },
    buyerDecl: flags(b.buyerDecl, ["reregister", "retention"]),
    special: clip(b.special, 240),
    placeSeller: clip(b.placeSeller, 60),
    dateSeller: clip(b.dateSeller, 20),
    placeBuyer: clip(b.placeBuyer, 60),
    dateBuyer: clip(b.dateBuyer, 20),
  };
}

/** GET – last saved entries of this car (or null) */
export async function GET(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  await dbConnect();
  const v = await Vehicle.findById(id).select("privateContract").lean();
  if (!v) return Response.json({ error: "Fahrzeugakte nicht gefunden." }, { status: 404 });
  return Response.json({ data: v.privateContract || null });
}

/** POST – save the entries and return the filled TÜV form as PDF */
export async function POST(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const data = clean(await req.json().catch(() => ({})));
  try {
    await dbConnect();
    await Vehicle.updateOne({ _id: id }, { $set: { privateContract: data } });
  } catch {
    /* PDF still works without saving */
  }
  try {
    const pdf = await renderPrivateContractPdf(data);
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${privateFileName(data)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json({ error: "PDF konnte nicht erstellt werden." }, { status: 500 });
  }
}
