export const runtime = "nodejs";

import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import DealCheck from "@/app/models/DealCheck";
import { getStaffUser } from "@/lib/messages";
import { serializeCheck } from "@/lib/dealCheckAi";
import { relearn } from "@/lib/brainServer";
import { listingKey } from "@/lib/dealerMarket";
import { fetchListingHtml, listingDescription } from "@/lib/listingFetch";
import { foundCount, listingCardDetails, parseListingHtml } from "@/lib/listingParser";
import { berlinDay } from "@/lib/sales";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const euro = (v) => {
  const n = Math.round(Number(String(v ?? "").replace(/[^\d]/g, "")));
  return n > 0 && n < 10_000_000 ? n : null;
};

const isId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));

export async function GET(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  await dbConnect();
  const doc = await DealCheck.findById(id).lean();
  if (!doc) return Response.json({ error: "Analyse nicht gefunden." }, { status: 404 });
  const vehicle = doc.vehicle || {};
  const url = doc.url || vehicle.url;
  if (!Object.hasOwn(vehicle, "savedCount") && listingKey(url)) {
    const page = await fetchListingHtml(url, { allowRedirects: false, timeoutMs: 3500 });
    if (page.html) {
      const parsed = parseListingHtml(page.html, url);
      if (foundCount(parsed) >= 2) {
        const live = listingCardDetails(parsed, listingDescription(page.html));
        const saved = listingCardDetails(vehicle, doc.description, doc.createdAt || undefined);
        const listedSince = saved.listedSince || live.listedSince;
        const savedCount = live.savedCount ?? saved.savedCount;
        doc.vehicle = { ...vehicle, listedSince, savedCount };
        await DealCheck.updateOne(
          { _id: id, "vehicle.savedCount": { $exists: false } },
          { $set: { "vehicle.listedSince": listedSince, "vehicle.savedCount": savedCount } },
          { timestamps: false },
        ).catch(() => null);
      }
    }
  }
  return Response.json({ check: serializeCheck(doc) });
}

export async function DELETE(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  await dbConnect();
  await DealCheck.deleteOne({ _id: id });
  return Response.json({ ok: true });
}

/**
 * PATCH /api/ankauf/check/:id – what really happened (the brain learns from it)
 *  { action: "bought", price, date?, vin? }
 *  { action: "sold", price, date? }
 *  { action: "vin", vin }            add the FIN later
 *  { action: "reset" }               not bought after all
 */
export async function PATCH(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  await dbConnect();
  const doc = await DealCheck.findById(id);
  if (!doc) return Response.json({ error: "Analyse nicht gefunden." }, { status: 404 });

  if (body?.action === "bought") {
    const price = euro(body.price);
    if (!price) return Response.json({ error: "Bitte den Einkaufspreis eingeben." }, { status: 400 });
    doc.purchase = {
      ...(doc.purchase?.toObject?.() || doc.purchase || {}),
      price,
      date: DAY.test(String(body.date || "")) ? body.date : berlinDay(),
      vin: String(body.vin || doc.vehicle?.vin || "").replace(/\s+/g, "").toUpperCase().slice(0, 17),
      by: user.name || user.email || "",
    };
  } else if (body?.action === "sold") {
    if (!doc.purchase?.price) return Response.json({ error: "Zuerst den Einkauf eintragen." }, { status: 400 });
    const price = euro(body.price);
    if (!price) return Response.json({ error: "Bitte den Verkaufspreis eingeben." }, { status: 400 });
    doc.purchase.soldPrice = price;
    doc.purchase.soldDate = DAY.test(String(body.date || "")) ? body.date : berlinDay();
  } else if (body?.action === "vin") {
    if (!doc.purchase?.price) return Response.json({ error: "Zuerst den Einkauf eintragen." }, { status: 400 });
    doc.purchase.vin = String(body.vin || "").replace(/\s+/g, "").toUpperCase().slice(0, 17);
  } else if (body?.action === "reset") {
    doc.purchase = null;
  } else {
    return Response.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  doc.markModified("purchase");
  await doc.save();
  // learn right away so the next check already uses it
  await relearn().catch(() => null);
  return Response.json({ check: serializeCheck(doc.toObject()) });
}
