// Kaufvertrag as A4 PDF (server only) – same layout as the company's existing
// document (logo box, sender line, grey vehicle table, amount bar, stamp).

import fs from "node:fs/promises";
import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { COMPANY } from "@/lib/company";
import { dateDE, formatEuro, monthDE, paymentLabel, remaining } from "@/lib/sales";

const ASSETS = path.join(process.cwd(), "src", "lib", "pdf-assets");

Font.register({
  family: "DejaVu",
  fonts: [
    { src: path.join(ASSETS, "DejaVuSans.ttf") },
    { src: path.join(ASSETS, "DejaVuSans-Bold.ttf"), fontWeight: "bold" },
  ],
});
// keep German words whole (no automatic hyphenation)
Font.registerHyphenationCallback((word) => [word]);

const LEFT = 50.4; // page margin left (pt)
const RIGHT = 51; // page margin right (pt)
const COL2 = 173.8; // value column
const COL3 = 313; // second label column
const COL4 = 429; // second value column

const s = StyleSheet.create({
  page: { fontFamily: "DejaVu", fontSize: 8, color: "#000000", paddingTop: 296.8, paddingBottom: 40, paddingLeft: LEFT, paddingRight: RIGHT },
  t: { fontSize: 8, lineHeight: 1.25 },
  b: { fontWeight: "bold" },

  logo: { position: "absolute", top: 41.9, left: LEFT, width: 240.2, height: 77.2 },
  company: { position: "absolute", top: 42.86, right: RIGHT, alignItems: "flex-end" },
  rightText: { textAlign: "right" },
  meta: { position: "absolute", top: 162.86, right: RIGHT, alignItems: "flex-end" },
  sender: { position: "absolute", top: 162.78, left: 53.3, width: 217, fontSize: 6, lineHeight: 1.25, color: "#8a8a8a", paddingBottom: 3, borderBottomWidth: 0.9, borderBottomColor: "#000000" },
  address: { position: "absolute", top: 188.43, left: 53.3 },
  titleBox: { position: "absolute", top: 248.5, left: LEFT },
  title: { fontSize: 10, lineHeight: 1.25, fontWeight: "bold" },

  // vehicle table
  row: { flexDirection: "row", height: 13.2, alignItems: "center", paddingLeft: 1.6 },
  rowGrey: { backgroundColor: "#ececec" },
  c1: { width: COL2 - LEFT - 1.6 },
  c2: { width: COL3 - COL2 },
  c3: { width: COL4 - COL3 },
  c4: { flex: 1 },

  line: { flexDirection: "row", paddingLeft: 1.6 },
  label: { width: COL2 - LEFT - 1.6 },
  value: { flex: 1, fontWeight: "bold" },

  amountBar: { flexDirection: "row", alignItems: "center", height: 15.7, backgroundColor: "#dcdcdc", paddingLeft: 1.6, marginTop: 24.6 },
  amountText: { fontSize: 10, lineHeight: 1.2, fontWeight: "bold" },

  bullets: { marginTop: 21.6, paddingLeft: 17.5, paddingRight: 8 },
  bulletRow: { flexDirection: "row" },
  bulletDot: { width: 8, fontSize: 8, lineHeight: 1.25 },

  stamp: { position: "absolute", top: 663.5, left: 51, width: 118.4, height: 54.2 },
  signLine: { position: "absolute", top: 720.4, height: 0.9, backgroundColor: "#000000" },
  signText: { position: "absolute", top: 731.62, fontSize: 8, lineHeight: 1.25 },

  watermark: { position: "absolute", top: 380, left: 0, right: 0, textAlign: "center", fontSize: 90, fontWeight: "bold", opacity: 0.08, transform: "rotate(-28deg)" },
});

let assetCache = null;
async function loadAssets() {
  if (assetCache) return assetCache;
  const read = (f) => fs.readFile(path.join(ASSETS, f)).catch(() => null);
  const [logo, stamp] = await Promise.all([read("pdf-logo.png"), read("pdf-stamp.png")]);
  assetCache = { logo, stamp };
  return assetCache;
}

const km = (n) => (n == null || n === "" ? "" : `${new Intl.NumberFormat("de-DE").format(Number(n))} km`);
const mark = (on) => (on ? "(x)" : "( )");

function T({ style, children }) {
  return <Text style={[s.t, style]}>{children}</Text>;
}

function ContractDocument({ c, logo, stamp }) {
  const v = c.vehicle || {};
  const b = c.buyer || {};
  const h = c.handover || {};
  const rest = remaining(c.total, c.deposit);
  const number = c.number || c.formerNumber || "Entwurf";

  const rows = [
    ["Fahrzeug:", v.name, "Kraftstoff:", v.fuel],
    ["FIN:", v.vin, "kW:", v.power],
    ["Erstzulassung:", v.firstRegistration, "HU/TÜV bis:", monthDE(h.tuevUntil)],
    ["Abgelesener Tachostand:", km(v.mileage), "", null],
    ["Getriebe:", v.gearbox, "", null],
  ];

  const terms = [
    "Als Betreff bitte immer die Referenznummer mit angeben, damit Ihre Zahlung korrekt zugeordnet werden kann.",
    "Das Fahrzeug bleibt bis zur  kompletten Zahlung Eigentum des Verkäufers.",
    "Differenzbesteuerung nach §25a, UstG, Keine USt. Ausweisbar.",
    c.warranty === "none"
      ? "Die Gewährleistung ist ausgeschlossen."
      : "Für Privatleute wird die Gewährleistung auf 1 Jahr beschränkt. Für Unternehmer wird die Gewährleistung ausgeschlossen.",
    "Soweit nicht anders angegeben entspricht das  Leistungsdatum dem Tag der Übergabe. Der Rechnungsbetrag ist sofort Zur Zahlung fällig.",
  ];

  return (
    <Document title={`Kaufvertrag ${number}`} author={COMPANY.name} subject="Kaufvertrag" creator={COMPANY.name} producer={COMPANY.name}>
      <Page size="A4" style={s.page}>
        {c.status === "draft" ? <Text style={[s.watermark, { color: "#0b1b33" }]} fixed>ENTWURF</Text> : null}
        {c.status === "cancelled" ? <Text style={[s.watermark, { color: "#c0262d", opacity: 0.12 }]} fixed>STORNIERT</Text> : null}

        {/* Logo */}
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf image */}
        {logo ? <Image src={logo} style={s.logo} fixed /> : null}

        {/* Company block (right) */}
        <View style={s.company} fixed>
          <T style={[s.b, s.rightText]}>{COMPANY.name}</T>
          <T style={s.rightText}>{COMPANY.street}</T>
          <T style={s.rightText}>
            {COMPANY.zip} {COMPANY.city}
          </T>
          <T style={s.rightText}> </T>
          <T style={s.rightText}>Email: {COMPANY.email}</T>
          <T style={s.rightText}>Telefon: {COMPANY.phone}</T>
          <T style={s.rightText}>Steuer-Nr.: {COMPANY.taxNumber}</T>
          <T style={s.rightText}>USt-IdNr: {COMPANY.vatId}</T>
          <T style={s.rightText}>Kontoinhaber: {COMPANY.bank.holder}</T>
          <T style={s.rightText}>IBAN: {COMPANY.bank.iban}</T>
          <T style={s.rightText}>BIC: {COMPANY.bank.bic}</T>
        </View>

        {/* Number + date (right) */}
        <View style={s.meta}>
          <T style={s.rightText}>Rechnungsnummer: {number}</T>
          <T style={s.rightText}>Datum: {dateDE(c.date)}</T>
        </View>

        {/* Sender line + buyer address */}
        <Text style={s.sender}>
          {COMPANY.name} • {COMPANY.street} • {COMPANY.zip} {COMPANY.city}
        </Text>
        <View style={s.address}>
          <T>{b.name || " "}</T>
          {b.street ? <T>{b.street}</T> : null}
          {b.zip || b.city ? <T>{[b.zip, b.city].filter(Boolean).join(" ")}</T> : null}
        </View>

        {/* Title */}
        <View style={s.titleBox}>
          <Text style={s.title}>Kaufvertrag</Text>
          <T>Rechnungsnummer {number}</T>
        </View>

        {/* Vehicle table */}
        {rows.map((r, i) => (
          <View key={i} style={[s.row, i % 2 === 0 ? s.rowGrey : null]}>
            <T style={s.c1}>{r[0]}</T>
            <T style={[s.c2, s.b]}>{r[1] || "–"}</T>
            <T style={s.c3}>{r[2]}</T>
            <T style={[s.c4, s.b]}>{r[2] ? r[3] || "–" : ""}</T>
          </View>
        ))}

        {/* Keys, information, agreements */}
        <View style={{ marginTop: 15 }}>
          <View style={[s.line, { marginBottom: 3.2 }]}>
            <T style={s.label}>Anzahl der Schlüssel:</T>
            <T style={s.value}>{h.keyCount ?? 0}</T>
          </View>
          {c.otherInfo ? (
            <View style={[s.line, { marginBottom: 3.2 }]}>
              <T style={s.label}>Sonstige Informationen:</T>
              <T style={s.value}>{c.otherInfo}</T>
            </View>
          ) : null}
          {c.agreements?.length ? (
            <View style={s.line}>
              <T style={s.label}>Besondere Vereinbarungen:</T>
              <T style={s.value}>{c.agreements.join("; ")}</T>
            </View>
          ) : null}
        </View>

        {/* Handed over papers */}
        <View style={[s.line, { marginTop: 16.4 }]}>
          <T style={[s.label, { paddingRight: 20 }]}>Das Fahrzeug wurde mit folgenden Papieren übergeben:</T>
          <View style={{ width: COL3 - COL2 }}>
            <T>
              {mark(h.brief)} <Text style={s.b}>KFZ Brief</Text>
            </T>
            <T>
              {mark(h.schein)} <Text style={s.b}>KFZ Schein</Text>
            </T>
            <T>
              {mark((h.keyCount ?? 0) > 0)} <Text style={s.b}>Schlüssel</Text>
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T>
              {mark(Boolean(h.tuevUntil))} <Text style={s.b}>ASU/TÜV</Text>
            </T>
            <T>
              {mark(h.sendLater)} <Text style={s.b}>wird zugeschickt</Text>
            </T>
          </View>
        </View>

        {/* Amount */}
        <View style={s.amountBar}>
          <Text style={[s.amountText, s.label]}>Rechnungsbetrag</Text>
          <Text style={s.amountText}>{formatEuro(c.total)}</Text>
        </View>
        <View style={[s.line, { marginTop: 1.6 }]}>
          <T style={[s.label, s.b]}>Anzahlung</T>
          <T style={{ flex: 1 }}>
            <Text style={s.b}>{formatEuro(c.deposit)}</Text> (Restbetrag: {formatEuro(rest)} ({paymentLabel(c.paymentMethod)}))
          </T>
        </View>

        {/* Terms */}
        <View style={s.bullets}>
          {terms.map((t, i) => (
            <View key={i} style={s.bulletRow}>
              <Text style={s.bulletDot}>•</Text>
              <T style={{ flex: 1 }}>{t}</T>
            </View>
          ))}
        </View>

        {/* Signatures */}
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf image */}
        {stamp ? <Image src={stamp} style={s.stamp} /> : null}
        <View style={[s.signLine, { left: LEFT, width: 160 }]} />
        <View style={[s.signLine, { left: 350.1, width: 159.2 }]} />
        <Text style={[s.signText, { left: LEFT }]}>Unterschrift des Verkäufers</Text>
        <Text style={[s.signText, { left: 350.1 }]}>Unterschrift des Käufers</Text>
      </Page>
    </Document>
  );
}

/** Returns the PDF as a Buffer. `contract` = serializeContract() output. */
export async function renderContractPdf(contract) {
  const { logo, stamp } = await loadAssets();
  return renderToBuffer(<ContractDocument c={contract} logo={logo} stamp={stamp} />);
}

export const pdfFileName = (c) => `Kaufvertrag_${c.number || c.formerNumber || "Entwurf"}.pdf`;
