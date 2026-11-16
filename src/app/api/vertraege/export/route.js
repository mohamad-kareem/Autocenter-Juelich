export const runtime = "nodejs";

import dbConnect from "@/lib/mongodb";
import Contract from "@/app/models/Contract";
import { getAdminUser } from "@/lib/messages";
import { buildContractFilter } from "@/lib/contractQuery";
import { errorResponse } from "@/lib/salesServer";
import { CONTRACT_STATUS, dateDE, paymentLabel, remaining } from "@/lib/sales";

const money = (n) => (Number(n) || 0).toFixed(2).replace(".", ",");
const cell = (v) => {
  const s = String(v ?? "");
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** GET /api/vertraege/export?… – CSV (Excel, semicolon) of the filtered list. Admin only. */
export async function GET(req) {
  const admin = await getAdminUser();
  if (!admin) return Response.json({ error: "Nur für Administratoren." }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  try {
    await dbConnect();
    const { tabs, tab, year, scope } = buildContractFilter(sp);
    const docs = await Contract.find(tabs[tab]).sort({ date: 1, seq: 1 }).maxTimeMS(8000).lean();
    const head = [
      "Datum",
      "Vertragsnummer",
      "Status",
      "Käufer",
      "Straße",
      "PLZ",
      "Ort",
      "Telefon",
      "Fahrzeug",
      "FIN",
      "Gesamtpreis",
      "Anzahlung",
      "Restbetrag",
      "Zahlungsart",
      "Bezahlt",
      "Bezahlt am",
    ];
    const lines = docs.map((d) =>
      [
        dateDE(d.date),
        d.number,
        CONTRACT_STATUS[d.status] || d.status,
        d.buyer?.name,
        d.buyer?.street,
        d.buyer?.zip,
        d.buyer?.city,
        d.buyer?.phone,
        d.vehicle?.name,
        d.vehicle?.vin,
        money(d.total),
        money(d.deposit),
        money(remaining(d.total, d.deposit)),
        paymentLabel(d.paymentMethod),
        d.status === "active" ? (d.paid ? "Ja" : "Nein") : "",
        d.paidAt ? dateDE(d.paidAt) : "",
      ]
        .map(cell)
        .join(";"),
    );
    const csv = `﻿${[head.join(";"), ...lines].join("\r\n")}\r\n`;
    const name = `Kaufvertraege_${scope === "archive" ? year || "Archiv" : year}${sp.get("month") ? `-${String(sp.get("month")).padStart(2, "0")}` : ""}.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err, "Export fehlgeschlagen.");
  }
}
