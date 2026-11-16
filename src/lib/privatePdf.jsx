// Privater Kaufvertrag – the TÜV SÜD form "Kaufvertrag für ein gebrauchtes Kraftfahrzeug"
// (Stand 12/2024) exactly as printed, with the entered data written into its boxes.
// Server only. The form page is the background; positions are the form's boxes in pt.

import fs from "node:fs/promises";
import path from "node:path";
import { Document, Font, Image, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { euroInWords } from "@/lib/germanNumber";
import { FORM_BOX, FORM_CHECK, FORM_H, FORM_W } from "@/lib/privateContract";

const ASSETS = path.join(process.cwd(), "src", "lib", "pdf-assets");

Font.register({
  family: "DejaVu",
  fonts: [
    { src: path.join(ASSETS, "DejaVuSans.ttf") },
    { src: path.join(ASSETS, "DejaVuSans-Bold.ttf"), fontWeight: "bold" },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const W = FORM_W;
const H = FORM_H;
const BOX = FORM_BOX;
const CHECK = FORM_CHECK;

const str = (v) => String(v ?? "").trim();

function Box({ id, value, mono }) {
  const text = str(value);
  if (!text) return null;
  const [top, left, right, h = 16.5] = BOX[id];
  const width = right - left - 8;
  // shrink long text so it stays inside its box
  let size = h < 10 ? 6.5 : 9.5;
  const factor = mono ? 0.6 : 0.54; // average glyph width of Helvetica / Courier in em
  if (text.length * factor * size > width) size = Math.max(5, width / (text.length * factor));
  return (
    <View style={{ position: "absolute", top, left: left + 4, width, height: h, justifyContent: "center" }}>
      <Text style={{ fontFamily: mono ? "Courier" : "Helvetica", fontSize: size, lineHeight: 1, letterSpacing: mono ? 0.3 : 0 }} maxLines={1}>
        {text}
      </Text>
    </View>
  );
}

function Check({ id, on }) {
  if (!on) return null;
  const [top, left] = CHECK[id];
  // a cross drawn with two thin bars – exactly inside the 6.6 pt box
  const bar = { position: "absolute", top: 3.0, left: 0.4, width: 5.8, height: 0.9, backgroundColor: "#000000" };
  return (
    <View style={{ position: "absolute", top, left, width: 6.6, height: 6.6 }}>
      <View style={{ ...bar, transform: "rotate(45deg)" }} />
      <View style={{ ...bar, transform: "rotate(-45deg)" }} />
    </View>
  );
}

const de = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(str(iso)) ? str(iso).split("-").reverse().join(".") : str(iso));
const euro = (n) => (Number(n) > 0 ? new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n)) : "");
const km = (n) => (Number(n) > 0 ? new Intl.NumberFormat("de-DE").format(Number(n)) : str(n));

function PrivateContract({ d, form }) {
  const s = d.seller || {};
  const b = d.buyer || {};
  const c = d.car || {};
  const g = d.guarantees || {};
  const k = d.buyerDecl || {};
  return (
    <Document title={`Kaufvertrag privat – ${str(c.maker)} ${str(c.type)}`.trim()} author="Autocenter Jülich">
      <Page size="A4" style={{ fontFamily: "DejaVu", color: "#000000", padding: 0 }}>
        <View fixed style={{ position: "absolute", top: 0, left: 0, width: W, height: H }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={form} style={{ width: W, height: H - 0.5 }} />
        </View>

        <Box id="sellerName" value={s.name} />
        <Box id="sellerZip" value={s.zip} />
        <Box id="sellerCity" value={s.city} />
        <Box id="sellerStreet" value={s.street} />
        <Box id="sellerPhone" value={s.phone} />

        <Box id="buyerName" value={b.name} />
        <Box id="buyerZip" value={b.zip} />
        <Box id="buyerCity" value={b.city} />
        <Box id="buyerStreet" value={b.street} />
        <Box id="buyerPhone" value={b.phone} />
        <Box id="buyerId" value={b.idNumber} />

        <Box id="maker" value={c.maker} />
        <Box id="type" value={c.type} />
        <Box id="plate" value={c.plate} />
        <Box id="firstRegistration" value={c.firstRegistration} />
        <Box id="zb2" value={c.zb2} mono />
        <Box id="vin" value={c.vin} mono />
        <Box id="nextHu" value={c.nextHu} />
        <Box id="mileage" value={c.mileage ? `${km(c.mileage)} km` : ""} />
        <Box id="owners" value={c.owners} />
        <Box id="extras" value={c.extras} />

        <Box id="price" value={euro(d.price)} />
        <Box id="priceWords" value={str(d.priceWords) || (Number(d.price) > 0 ? euroInWords(d.price) : "")} />

        <Check id="notCommercial" on={g.notCommercial} />
        <Check id="accidentFree" on={g.accidentFree} />
        <Check id="noOtherDamage" on={g.noOtherDamage} />
        <Check id="onlyDamages" on={g.onlyDamages} />
        <Box id="damagesText" value={g.onlyDamages ? g.damagesText : ""} />
        <Check id="originalEngine" on={g.originalEngine} />
        <Check id="exchangeEngine" on={g.exchangeEngine} />
        <Check id="engineKmCheck" on={g.engineKmCheck} />
        <Box id="engineKm" value={g.engineKmCheck ? km(g.engineKm) : ""} />
        <Check id="kmCorrect" on={g.kmCorrect} />
        <Check id="ownersCorrect" on={g.ownersCorrect} />

        <Check id="reregister" on={k.reregister} />
        <Check id="retention" on={k.retention} />

        <Box id="special" value={d.special} />
        <Box id="placeSeller" value={d.placeSeller} />
        <Box id="dateSeller" value={de(d.dateSeller)} />
        <Box id="placeBuyer" value={d.placeBuyer} />
        <Box id="dateBuyer" value={de(d.dateBuyer)} />
      </Page>
    </Document>
  );
}

// The form page is read as a file buffer – a plain path does not work on Windows
// ("C:\\…" is taken for a web address and the page stays blank).
let formCache = null;
export async function renderPrivateContractPdf(data) {
  formCache ||= await fs.readFile(path.join(ASSETS, "privatvertrag-form.png"));
  return renderToBuffer(<PrivateContract d={data || {}} form={formCache} />);
}

export const privateFileName = (d) =>
  `Kaufvertrag_privat_${[d?.car?.maker, d?.car?.type].map(str).filter(Boolean).join("_").replace(/[^\wäöüÄÖÜß-]+/g, "_") || "Fahrzeug"}.pdf`;
