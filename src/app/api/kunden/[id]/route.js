export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Customer from "@/app/models/Customer";
import Contract from "@/app/models/Contract";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { SaleError, contractRow, errorResponse, findCustomerMatch, isId, serializeCustomer } from "@/lib/salesServer";
import { normEmail, normPhone, str } from "@/lib/sales";

/** GET – customer with contracts and bought cars */
export async function GET(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await Customer.findById(id).lean();
    if (!doc) throw new SaleError("Kunde nicht gefunden.", 404);
    const [contracts, vehicles] = await Promise.all([
      Contract.find({ customerId: doc._id, status: { $ne: "draft" } }).sort({ date: -1 }).lean(),
      Vehicle.find({ $or: [{ "sale.customerId": doc._id }, { "saleHistory.customerId": doc._id }] })
        .select("name vin phase sale")
        .lean(),
    ]);
    return Response.json({
      customer: serializeCustomer(doc),
      mergedInto: doc.mergedInto ? String(doc.mergedInto) : "",
      contracts: contracts.map(contractRow),
      vehicles: vehicles.map((v) => ({
        _id: String(v._id),
        name: v.name,
        vin: v.vin,
        soldAt: String(v.sale?.customerId || "") === id ? v.sale?.soldAt || "" : "",
        current: String(v.sale?.customerId || "") === id,
        handedOverAt: v.sale?.handedOverAt || "",
        warrantyUntil: v.sale?.warrantyUntil || "",
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** PATCH – edit contact details */
export async function PATCH(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  try {
    await dbConnect();
    const doc = await Customer.findById(id);
    if (!doc || doc.mergedInto) throw new SaleError("Kunde nicht gefunden.", 404);
    const next = {
      name: str(b.name ?? doc.name, 120),
      street: str(b.street ?? doc.street, 120),
      zip: str(b.zip ?? doc.zip, 10),
      city: str(b.city ?? doc.city, 80),
      phone: str(b.phone ?? doc.phone, 40),
      email: normEmail(b.email ?? doc.email).slice(0, 120),
      idNumber: str(b.idNumber ?? doc.idNumber, 40),
      notes: str(b.notes ?? doc.notes, 2000),
    };
    if (!next.name) throw new SaleError("Bitte einen Namen angeben.", 400);
    const dup = await findCustomerMatch(next, null, doc._id);
    if (dup) {
      throw new SaleError(`Diese Telefonnummer / E-Mail gehört bereits zu ${dup.name}. Bitte zusammenführen.`, 409, {
        existingId: String(dup._id),
      });
    }
    doc.set({ ...next, phoneNorm: normPhone(next.phone) });
    await doc.save();
    return Response.json({ customer: serializeCustomer(doc) });
  } catch (err) {
    return errorResponse(err, "Kunde konnte nicht gespeichert werden.");
  }
}

/**
 * DELETE – removes the customer. Contracts keep their own copy of the buyer
 * data (name, address …), only the link to this customer entry is cleared.
 */
export async function DELETE(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await Customer.findById(id).lean();
    if (!doc) throw new SaleError("Kunde nicht gefunden.", 404);
    await Promise.all([
      Contract.updateMany({ customerId: doc._id }, { $set: { customerId: null } }),
      Vehicle.updateMany({ "sale.customerId": doc._id }, { $set: { "sale.customerId": null } }),
      Vehicle.updateMany(
        { "saleHistory.customerId": doc._id },
        { $set: { "saleHistory.$[h].customerId": null } },
        { arrayFilters: [{ "h.customerId": doc._id }] },
      ),
      // entries merged into this one would point nowhere – delete them too
      Customer.deleteMany({ mergedInto: doc._id }),
    ]);
    await Customer.deleteOne({ _id: doc._id });
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Kunde konnte nicht gelöscht werden.");
  }
}
