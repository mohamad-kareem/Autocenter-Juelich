export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import { getStaffUser } from "@/lib/messages";
import { SaleError, errorResponse, isId, serializeContract } from "@/lib/salesServer";
import { pdfFileName, renderContractPdf } from "@/lib/contractPdf";
import { escapeHtml, sendMail } from "@/lib/mailer";
import { COMPANY } from "@/lib/company";
import { normEmail } from "@/lib/sales";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST /api/vertraege/:id/email – { to? } sends the PDF to the buyer */
export async function POST(req, { params }) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  try {
    await dbConnect();
    const doc = await Contract.findById(id);
    if (!doc) throw new SaleError("Vertrag nicht gefunden.", 404);
    if (doc.status === "draft") throw new SaleError("Entwürfe können nicht versendet werden.", 409);
    const to = normEmail(body?.to || doc.buyer?.email);
    if (!EMAIL_RE.test(to)) throw new SaleError("Bitte eine gültige E-Mail-Adresse angeben.", 400);

    const contract = serializeContract(doc);
    const pdf = await renderContractPdf(contract);
    const name = contract.buyer.name || "Kundin, sehr geehrter Kunde";
    const result = await sendMail({
      to,
      replyTo: COMPANY.email,
      subject: `Ihr Kaufvertrag ${contract.number} – ${COMPANY.name}`,
      text: `Guten Tag ${contract.buyer.name},\n\nim Anhang erhalten Sie Ihren Kaufvertrag ${contract.number} für ${contract.vehicle.name}.\n\nVielen Dank für Ihr Vertrauen.\n\nMit freundlichen Grüßen\n${COMPANY.name}\n${COMPANY.street}, ${COMPANY.zip} ${COMPANY.city}\nTel. ${COMPANY.phone}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1a2b;line-height:1.55">
        <p>Guten Tag ${escapeHtml(name)},</p>
        <p>im Anhang erhalten Sie Ihren Kaufvertrag <strong>${escapeHtml(contract.number)}</strong> für <strong>${escapeHtml(contract.vehicle.name)}</strong>.</p>
        <p>Vielen Dank für Ihr Vertrauen.</p>
        <p style="margin-top:22px">Mit freundlichen Grüßen<br><strong>${escapeHtml(COMPANY.name)}</strong><br>
        <span style="color:#64748b">${escapeHtml(COMPANY.street)}, ${escapeHtml(COMPANY.zip)} ${escapeHtml(COMPANY.city)} · Tel. ${escapeHtml(COMPANY.phone)}</span></p>
      </div>`,
      attachments: [{ filename: pdfFileName(contract), content: pdf, contentType: "application/pdf" }],
    });
    if (!result.sent) throw new SaleError(`E-Mail konnte nicht gesendet werden. ${result.error}`.trim(), 502);

    return Response.json({ ok: true, to });
  } catch (err) {
    return errorResponse(err, "E-Mail konnte nicht gesendet werden.");
  }
}
