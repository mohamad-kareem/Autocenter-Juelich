export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, isId } from "@/lib/salesServer";
import { privateFileName, renderPrivateContractPdf } from "@/lib/privatePdf";

/** GET /api/privatvertraege/:id/pdf[?download=1] – the filled TÜV-SÜD form */
export async function GET(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await PrivateContract.findById(id).select("data").lean();
    if (!doc) return Response.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
    const pdf = await renderPrivateContractPdf(doc.data || {});
    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${privateFileName(doc.data)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err, "PDF konnte nicht erstellt werden.");
  }
}
