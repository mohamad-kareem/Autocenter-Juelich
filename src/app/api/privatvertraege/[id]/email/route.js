export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import PrivateContract from "@/app/models/PrivateContract";
import { getStaffUser } from "@/lib/messages";
import { SaleError, errorResponse, isId } from "@/lib/salesServer";
import { privateFileName, renderPrivateContractPdf } from "@/lib/privatePdf";
import { escapeHtml, sendMail } from "@/lib/mailer";
import { COMPANY } from "@/lib/company";
import { normEmail } from "@/lib/sales";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST /api/privatvertraege/:id/email – { to } sends the filled TÜV form as PDF */
export async function POST(req, { params }) {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Ungültige ID." }, { status: 400 });
  const body = await req.json().catch(() => ({}));

  try {
    await dbConnect();
    const doc = await PrivateContract.findById(id);
    if (!doc) throw new SaleError("Vertrag nicht gefunden.", 404);
    const to = normEmail(body?.to);
    if (!EMAIL_RE.test(to)) throw new SaleError("Bitte eine gültige E-Mail-Adresse angeben.", 400);

    const data = doc.data || {};
    const pdf = await renderPrivateContractPdf(data);
    const buyer = String(data.buyer?.name || "").trim();
    const car = [data.car?.maker, data.car?.type].filter(Boolean).join(" ") || "das Fahrzeug";
    const result = await sendMail({
      to,
      replyTo: COMPANY.email,
      subject: `Ihr Kaufvertrag – ${car}`,
      text: `Guten Tag${buyer ? ` ${buyer}` : ""},\n\nim Anhang erhalten Sie den Kaufvertrag für ${car}.\n\nVielen Dank für Ihr Vertrauen.\n\nMit freundlichen Grüßen\n${COMPANY.name}\n${COMPANY.street}, ${COMPANY.zip} ${COMPANY.city}\nTel. ${COMPANY.phone}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1a2b;line-height:1.55">
        <p>Guten Tag${buyer ? ` ${escapeHtml(buyer)}` : ""},</p>
        <p>im Anhang erhalten Sie den Kaufvertrag für <strong>${escapeHtml(car)}</strong>.</p>
        <p>Vielen Dank für Ihr Vertrauen.</p>
        <p style="margin-top:22px">Mit freundlichen Grüßen<br><strong>${escapeHtml(COMPANY.name)}</strong><br>
        <span style="color:#64748b">${escapeHtml(COMPANY.street)}, ${escapeHtml(COMPANY.zip)} ${escapeHtml(COMPANY.city)} · Tel. ${escapeHtml(COMPANY.phone)}</span></p>
      </div>`,
      attachments: [{ filename: privateFileName(data), content: pdf, contentType: "application/pdf" }],
    });
    if (!result.sent) throw new SaleError(`E-Mail konnte nicht gesendet werden. ${result.error}`.trim(), 502);

    await PrivateContract.updateOne({ _id: id }, { $set: { mailTo: to } });
    return Response.json({ ok: true, to });
  } catch (err) {
    return errorResponse(err, "E-Mail konnte nicht gesendet werden.");
  }
}
