export const runtime = "nodejs";

import PrivateContract from "@/app/models/PrivateContract";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, inTransaction, isId } from "@/lib/salesServer";
import { applyPrivateSale } from "@/lib/privateSale";
import { cleanPrivate, privateSummary } from "@/lib/privateContract";

/** POST /api/privatvertraege – { data, vehicleId?, adId? } → { contract: { _id }, sold } (car marked as sold once a buyer is entered) */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const data = cleanPrivate(body?.data);
  try {
    const result = await inTransaction(async (session) => {
      const doc = new PrivateContract({
        data,
        ...privateSummary(data),
        vehicleId: isId(body?.vehicleId) ? body.vehicleId : null,
        adId: String(body?.adId || "").slice(0, 40),
        createdBy: user.name || "",
      });
      const sold = await applyPrivateSale({ doc, user, session });
      await doc.save(session ? { session } : {});
      return { _id: String(doc._id), sold };
    });
    return Response.json({ contract: { _id: result._id }, sold: result.sold }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Vertrag konnte nicht gespeichert werden.");
  }
}
