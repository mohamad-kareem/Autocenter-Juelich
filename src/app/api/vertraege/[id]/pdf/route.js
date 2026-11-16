export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import { getStaffUser } from "@/lib/messages";
import { errorResponse, isId, serializeContract } from "@/lib/salesServer";
import { pdfFileName, renderContractPdf } from "@/lib/contractPdf";

/** GET /api/vertraege/:id/pdf[?download=1] */
export async function GET(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  try {
    await dbConnect();
    const doc = await Contract.findById(id).lean();
    if (!doc) return Response.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
    const contract = serializeContract(doc);
    const pdf = await renderContractPdf(contract);
    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${pdfFileName(contract)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err, "PDF konnte nicht erstellt werden.");
  }
}
