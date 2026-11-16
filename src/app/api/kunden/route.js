export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Customer from "@/app/models/Customer";
import Contract from "@/app/models/Contract";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, findCustomerMatch, serializeCustomer } from "@/lib/salesServer";
import { normEmail, normPhone, remaining, str } from "@/lib/sales";

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** GET /api/kunden?q=&suggest=1 */
export async function GET(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const q = String(sp.get("q") || "").trim().slice(0, 80);
  const suggest = sp.get("suggest") === "1";

  try {
    await dbConnect();
    const filter = { mergedInto: null };
    if (q) {
      const rx = { $regex: esc(q), $options: "i" };
      const or = [{ name: rx }, { email: rx }, { city: rx }, { phone: rx }];
      const digits = normPhone(q);
      if (digits.length >= 3) or.push({ phoneNorm: { $regex: esc(digits) } });
      filter.$or = or;
    } else if (suggest) {
      return Response.json({ customers: [] });
    }

    const docs = await Customer.find(filter)
      .sort(q ? { name: 1 } : { updatedAt: -1 })
      .limit(suggest ? 6 : 300)
      .maxTimeMS(3000)
      .lean();
    const customers = docs.map(serializeCustomer);
    if (suggest || !customers.length) return Response.json({ customers });

    // contracts per customer: count, cars, open amount
    const stats = await Contract.aggregate([
      { $match: { customerId: { $in: docs.map((d) => d._id) }, status: "active" } },
      { $sort: { date: -1, createdAt: -1 } },
      {
        $group: {
          _id: "$customerId",
          count: { $sum: 1 },
          cars: { $push: "$vehicle.name" },
          vehicles: { $push: { name: "$vehicle.name", vin: "$vehicle.vin", firstRegistration: "$vehicle.firstRegistration" } },
          rows: { $push: { t: "$total", d: "$deposit", p: "$paid" } },
        },
      },
    ]).option({ maxTimeMS: 3000 });
    const byId = new Map(stats.map((s) => [String(s._id), s]));
    for (const c of customers) {
      const s = byId.get(c._id);
      c.contracts = s?.count || 0;
      c.cars = s?.cars || [];
      // newest purchase first
      c.vehicles = (s?.vehicles || []).map((v) => ({ name: v.name || "", vin: v.vin || "", firstRegistration: v.firstRegistration || "" }));
      c.open = (s?.rows || []).filter((r) => !r.p).reduce((sum, r) => sum + remaining(r.t, r.d), 0);
    }
    return Response.json({ customers });
  } catch (err) {
    return errorResponse(err, "Kunden konnten nicht geladen werden.");
  }
}

/** POST /api/kunden – add a customer by hand (no duplicates by phone / e-mail) */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const data = {
    name: str(b.name, 120),
    street: str(b.street, 120),
    zip: str(b.zip, 10),
    city: str(b.city, 80),
    phone: str(b.phone, 40),
    email: normEmail(b.email).slice(0, 120),
    idNumber: str(b.idNumber, 40),
    notes: str(b.notes, 2000),
  };
  if (!data.name) return Response.json({ error: "Bitte einen Namen angeben." }, { status: 400 });
  try {
    await dbConnect();
    const dup = await findCustomerMatch(data);
    if (dup) {
      return Response.json(
        { error: `${dup.name} ist bereits mit dieser Telefonnummer oder E-Mail gespeichert.`, existingId: String(dup._id) },
        { status: 409 },
      );
    }
    const doc = await Customer.create({ ...data, phoneNorm: normPhone(data.phone), source: "manuell", createdBy: user.name || "" });
    return Response.json({ customer: serializeCustomer(doc) }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Kunde konnte nicht gespeichert werden.");
  }
}
