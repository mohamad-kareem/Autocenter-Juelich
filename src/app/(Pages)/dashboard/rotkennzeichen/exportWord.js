// Fahrtenbuch as Word file (.docx), built in the browser.

import { MONTHS_LONG, MONTHS_SHORT, formatRange, makerShort } from "@/lib/redPlates";

export async function exportFahrtenbuch({ plate, rows, fromMonth, toMonth, fromYear, toYear }) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    PageOrientation,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  const head = ["Nr.", "Datum Beginn / Ende", "Art", "Herst.", "FZ-Ident.Nr", "Fahrstrecke", "Fahrer"];
  const widths = [6, 24, 7, 12, 19, 18, 14];
  const border = { style: BorderStyle.SINGLE, size: 4, color: "B9C1CC" };
  const borders = { top: border, bottom: border, left: border, right: border };

  const cell = (text, i, header = false) =>
    new TableCell({
      width: { size: widths[i], type: WidthType.PERCENTAGE },
      borders,
      shading: header ? { type: ShadingType.CLEAR, color: "auto", fill: "E6EAEF" } : undefined,
      margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [new Paragraph({ children: [new TextRun({ text: String(text || "-"), bold: header, size: header ? 18 : 18, font: "Arial" })] })],
    });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, i, true)) }),
      ...rows.map(
        (t) =>
          new TableRow({
            children: [
              t.rotbuchNr ?? "-",
              formatRange(t.start, t.end),
              t.type || "PKW",
              makerShort(t.maker),
              t.vin,
              t.route,
              t.driver,
            ].map((v, i) => cell(v === "" || v == null ? "-" : v, i)),
          }),
      ),
    ],
  });

  const doc = new Document({
    creator: "Autocenter Jülich",
    title: `Fahrtenbuch ${plate}`,
    sections: [
      {
        properties: { page: { size: { orientation: PageOrientation.LANDSCAPE }, margin: { top: 900, bottom: 900, left: 900, right: 900 } } },
        children: [
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: "Fahrtenbuch", bold: true, font: "Arial", size: 36 })] }),
          new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: `Kennzeichen: ${plate}`, font: "Arial", size: 22 })] }),
          new Paragraph({
            spacing: { after: 240 },
            children: [new TextRun({ text: `Zeitraum: ${MONTHS_LONG[fromMonth]} ${fromYear} bis ${MONTHS_LONG[toMonth]} ${toYear}`, font: "Arial", size: 22 })],
          }),
          table,
          new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 240 }, children: [new TextRun({ text: "Autocenter Jülich", font: "Arial", size: 16, color: "64748B" })] }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const name = `Fahrtenbuch_${plate.replace(/\s+/g, "-")}_${MONTHS_SHORT[fromMonth]}-${fromYear}_bis_${MONTHS_SHORT[toMonth]}-${toYear}.docx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
