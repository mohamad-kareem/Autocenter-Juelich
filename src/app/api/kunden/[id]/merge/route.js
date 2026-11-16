export const runtime = "nodejs";

import Customer from "@/app/models/Customer";
import Contract from "@/app/models/Contract";
import Vehicle from "@/app/models/Vehicle";
import { getStaffUser } from "@/lib/messages";
import { SaleError, errorResponse, inTransaction, isId, serializeCustomer } from "@/lib/salesServer";
import { normPhone } from "@/lib/sales";

/** POST /api/kunden/:id/merge – { otherId } moves everything of `otherId` into `id` */
export async function POST(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  const { otherId } = await req.json().catch(() => ({}));
  if (!isId(id) || !isId(otherId) || id === otherId) {
    return Response.json({ error: "Bitte zwei verschiedene Kunden wählen." }, { status: 400 });
  }

  try {
    const keep = await inTransaction(async (session) => {
      const [target, other] = await Promise.all([
        Customer.findById(id, null, { session }),
        Customer.findById(otherId, null, { session }),
      ]);
      if (!target || target.mergedInto || !other || other.mergedInto) throw new SaleError("Kunde nicht gefunden.", 404);

      for (const k of ["street", "zip", "city", "phone", "email", "idNumber"]) if (!target[k] && other[k]) target[k] = other[k];
      target.phoneNorm = normPhone(target.phone);
      if (other.notes) target.notes = [target.notes, other.notes].filter(Boolean).join("\n").slice(0, 2000);
      await target.save({ session });

      await Contract.updateMany({ customerId: other._id }, { $set: { customerId: target._id } }, { session });
      await Vehicle.updateMany({ "sale.customerId": other._id }, { $set: { "sale.customerId": target._id } }, { session });
      await Vehicle.updateMany(
        { "saleHistory.customerId": other._id },
        { $set: { "saleHistory.$[h].customerId": target._id } },
        { session, arrayFilters: [{ "h.customerId": other._id }] },
      );

      other.mergedInto = target._id;
      other.notes = [other.notes, `Zusammengeführt mit ${target.name} von ${user.name || "Team"}`].filter(Boolean).join("\n").slice(0, 2000);
      await other.save({ session });
      return target;
    });
    return Response.json({ customer: serializeCustomer(keep) });
  } catch (err) {
    return errorResponse(err, "Zusammenführen fehlgeschlagen.");
  }
}
