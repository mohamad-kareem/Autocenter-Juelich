"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { ErrorNote, api } from "@/app/(components)/sales/ui";
import VehicleFilePanel from "@/app/(components)/sales/VehicleFilePanel";
import { euroInWords } from "@/lib/germanNumber";
import { isPhone, phoneChars } from "@/lib/sales";
import { FORM_BOX, FORM_CHECK, FORM_H, FORM_W } from "@/lib/privateContract";

/** form box → [group, key] in the data */
const FIELDS = {
  sellerName: ["seller", "name"],
  sellerZip: ["seller", "zip"],
  sellerCity: ["seller", "city"],
  sellerStreet: ["seller", "street"],
  sellerPhone: ["seller", "phone"],
  buyerName: ["buyer", "name"],
  buyerZip: ["buyer", "zip"],
  buyerCity: ["buyer", "city"],
  buyerStreet: ["buyer", "street"],
  buyerPhone: ["buyer", "phone"],
  buyerId: ["buyer", "idNumber"],
  maker: ["car", "maker"],
  type: ["car", "type"],
  plate: ["car", "plate"],
  firstRegistration: ["car", "firstRegistration"],
  zb2: ["car", "zb2"],
  vin: ["car", "vin"],
  nextHu: ["car", "nextHu"],
  mileage: ["car", "mileage"],
  owners: ["car", "owners"],
  extras: ["car", "extras"],
  price: [null, "price"],
  priceWords: [null, "priceWords"],
  damagesText: ["guarantees", "damagesText"],
  engineKm: ["guarantees", "engineKm"],
  special: [null, "special"],
  placeSeller: [null, "placeSeller"],
  dateSeller: [null, "dateSeller"],
  placeBuyer: [null, "placeBuyer"],
  dateBuyer: [null, "dateBuyer"],
};

const LABELS = {
  sellerName: "Verkäufer Name, Vorname",
  sellerZip: "Verkäufer PLZ",
  sellerCity: "Verkäufer Ort",
  sellerStreet: "Verkäufer Straße, Hausnummer",
  sellerPhone: "Verkäufer Telefon",
  buyerName: "Käufer Name, Vorname",
  buyerZip: "Käufer PLZ",
  buyerCity: "Käufer Ort",
  buyerStreet: "Käufer Straße, Hausnummer",
  buyerPhone: "Käufer Telefon",
  buyerId: "Pass-/Personalausweis-Nummer, ausstellende Behörde",
  maker: "Hersteller",
  type: "Typ",
  plate: "Amtl. Kennzeichen",
  firstRegistration: "Erstzulassung",
  zb2: "Zulassungsbescheinigung Teil 2 (Kfz-Brief)-Nr.",
  vin: "Fahrzeug-Ident-Nr",
  nextHu: "Nächste HU",
  mileage: "Abgelesener km-Stand",
  owners: "Anzahl der Vorbesitzer",
  extras: "Mitverkaufte/s Zubehör/Zusatzausstattung",
  price: "Kaufpreis Euro",
  priceWords: "Kaufpreis in Worten",
  damagesText: "Schäden (Zahl, Art, Umfang)",
  engineKm: "Laufleistung Motor (km)",
  special: "Sondervereinbarungen",
  placeSeller: "Ort (Verkäufer)",
  dateSeller: "Datum (Verkäufer)",
  placeBuyer: "Ort (Käufer)",
  dateBuyer: "Datum (Käufer)",
};

const CHECKS = {
  notCommercial: ["guarantees", "nicht gewerblich genutzt"],
  accidentFree: ["guarantees", "unfallfrei"],
  noOtherDamage: ["guarantees", "keinen sonstigen Schaden"],
  onlyDamages: ["guarantees", "nur folgende Schäden"],
  originalEngine: ["guarantees", "mit dem Original-Motor"],
  exchangeEngine: ["guarantees", "mit einem Austausch-/Ersatzmotor"],
  engineKmCheck: ["guarantees", "Laufleistung (Motor)"],
  kmCorrect: ["guarantees", "km-Stand entspricht der Gesamtlaufleistung"],
  ownersCorrect: ["guarantees", "Anzahl der Vorbesitzer stimmt"],
  reregister: ["buyerDecl", "Käufer meldet das Fahrzeug um"],
  retention: ["buyerDecl", "Eigentumsvorbehalt"],
};

const pct = (v, of) => `${(v / of) * 100}%`;
const normVin = (v) => String(v || "").replace(/\s+/g, "").toUpperCase();

/** one input exactly over its box on the form */
function SheetInput({ id, value, onChange, placeholder, mono }) {
  const [top, left, right, h = 16.5] = FORM_BOX[id];
  const small = h < 10;
  return (
    <input
      aria-label={LABELS[id]}
      title={LABELS[id]}
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      spellCheck={false}
      autoComplete="off"
      className={`absolute rounded-[1px] border-0 bg-[#d6e0fb]/70 px-[0.67cqw] text-black outline-none transition placeholder:text-[#7d879a] hover:bg-[#c8d5fa] focus:bg-white focus:ring-[1.5px] focus:ring-[#1d4f91] ${mono ? "font-mono tracking-[0.03em]" : ""}`}
      style={{
        top: pct(top, FORM_H),
        left: pct(left, FORM_W),
        width: pct(right - left, FORM_W),
        height: pct(h, FORM_H),
        fontSize: small ? "1.1cqw" : "1.6cqw",
        fontFamily: mono ? undefined : "Helvetica, Arial, sans-serif",
      }}
    />
  );
}

/** a check box of the form – clickable a bit around the little square */
function SheetCheck({ id, on, onToggle }) {
  const [top, left] = FORM_CHECK[id];
  const pad = 2.4;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={Boolean(on)}
      aria-label={CHECKS[id][1]}
      title={CHECKS[id][1]}
      onClick={onToggle}
      className="absolute flex cursor-pointer items-center justify-center rounded-[1px] hover:bg-[#1d4f91]/10 focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-[#1d4f91]"
      style={{ top: pct(top - pad, FORM_H), left: pct(left - pad, FORM_W), width: pct(6.6 + 2 * pad, FORM_W), height: pct(6.6 + 2 * pad, FORM_H) }}
    >
      {on ? (
        <svg viewBox="0 0 10 10" className="h-[58%] w-[58%]" aria-hidden="true">
          <path d="M1 1 9 9M9 1 1 9" stroke="#000" strokeWidth="1.5" strokeLinecap="square" />
        </svg>
      ) : null}
    </button>
  );
}

/** Privater Kaufvertrag – the TÜV-SÜD form, filled in on screen. New contract or "Bearbeiten" (like the normal Kaufvertrag). */
export default function PrivateContractForm({ initial, contractId = "", vehicleId = "", adId = "" }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const editing = Boolean(contractId);

  const setField = (key, raw) => {
    const [g, k] = FIELDS[key];
    const val = key === "sellerPhone" || key === "buyerPhone" ? phoneChars(raw) : raw;
    setD((x) => {
      const next = g ? { ...x, [g]: { ...x[g], [k]: val } } : { ...x, [k]: val };
      // typing into the damages / engine km box ticks its check box
      if (key === "damagesText" && val.trim()) next.guarantees = { ...next.guarantees, onlyDamages: true };
      if (key === "engineKm" && val.trim()) next.guarantees = { ...next.guarantees, engineKmCheck: true };
      return next;
    });
  };
  const toggle = (key) => {
    const [g] = CHECKS[key];
    setD((x) => ({ ...x, [g]: { ...x[g], [key]: !x[g][key] } }));
  };
  const priceNum = Number(String(d.price).replace(/\./g, "").replace(",", ".")) || 0;

  // car data from the vehicle file when the boxes are still empty
  const onFileLoaded = useCallback((res) => {
    const v = res?.vehicle;
    if (!v) return;
    setD((x) => {
      const name = String(v.name || "").trim();
      const maker = name.split(/\s+/)[0] || "";
      const fill = (cur, val) => (String(cur || "").trim() ? cur : val == null ? "" : String(val));
      const tu = /^\d{4}-\d{2}$/.test(String(v.tuevUntil || "")) ? `${v.tuevUntil.slice(5, 7)}/${v.tuevUntil.slice(0, 4)}` : "";
      return {
        ...x,
        car: {
          ...x.car,
          maker: fill(x.car.maker, maker),
          type: fill(x.car.type, name.slice(maker.length).trim()),
          firstRegistration: fill(x.car.firstRegistration, v.firstRegistration),
          vin: fill(x.car.vin, v.vin),
          nextHu: fill(x.car.nextHu, tu),
          mileage: fill(x.car.mileage, v.mileage),
          owners: fill(x.car.owners, v.owners),
        },
        price: fill(x.price, v.price),
      };
    });
  }, []);

  /** save → the contract page (PDF, Drucken, E-Mail, Zahlung) – like the normal Kaufvertrag */
  async function save() {
    setErr("");
    const phones = [d.seller.phone, d.buyer.phone].filter((p) => String(p || "").trim());
    if (phones.some((p) => !isPhone(p))) {
      setErr("Die Telefonnummer darf nur Zahlen, Leerzeichen, „/“ und „-“ enthalten.");
      return;
    }
    setBusy(true);
    const res = editing
      ? await api(`/api/privatvertraege/${contractId}`, { method: "PATCH", body: { data: d } })
      : await api("/api/privatvertraege", { method: "POST", body: { data: d, vehicleId, adId } });
    if (!res.ok) {
      setBusy(false);
      setErr(res.data.error || "Vertrag konnte nicht gespeichert werden.");
      return;
    }
    router.push(`/dashboard/vertraege/privat/${editing ? contractId : res.data.contract._id}`);
    router.refresh();
  }

  const vin = normVin(d.car.vin);
  const lookupVin = vin.length === 17 ? vin : "";

  return (
    <div className="mx-auto max-w-[1280px]">
      {/* Action bar – like the Kaufvertrag */}
      <div className="sticky top-14 z-20 mb-4 flex flex-wrap items-center gap-2 px-4 py-2.5 ind-stickybar rounded-b-[4px] border-x border-[#a9b0b9] lg:top-0">
        <Link
          href={editing ? `/dashboard/vertraege/privat/${contractId}` : "/dashboard/vertraege?tab=privat"}
          className="rounded-md p-1.5 text-muted hover:bg-white hover:text-ink"
          aria-label="Zurück"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="min-w-0 truncate text-[15px] font-semibold text-ink">{editing ? "Privatvertrag bearbeiten" : "Neuer Kaufvertrag"}</h1>
        {!editing ? (
          <div className="ind-seg ml-2 inline-flex">
            <Link
              href={`/dashboard/vertraege/neu${adId ? `?ad=${encodeURIComponent(adId)}` : vehicleId ? `?fahrzeug=${vehicleId}` : ""}`}
              className="ind-seg-btn"
              title="Kaufvertrag vom Händler"
            >
              Händler
            </Link>
            <span className="ind-seg-btn ind-seg-on">Privat</span>
          </div>
        ) : null}
        <span className="mr-auto" />
        <button type="button" onClick={save} disabled={busy} className="btn btn-primary">
          {busy ? <Loader2 className="animate-spin" /> : <Save />} {editing ? "Änderungen speichern" : "Speichern"}
        </button>
      </div>

      {err ? (
        <div className="mb-3">
          <ErrorNote onClose={() => setErr("")}>{err}</ErrorNote>
        </div>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
        {/* ----------------------------- the TÜV-SÜD form ----------------------------- */}
        <div className="overflow-x-auto">
          <div
            className="relative mx-auto w-full min-w-[620px] max-w-[860px] overflow-hidden bg-white shadow-card ring-1 ring-line"
            style={{ aspectRatio: `${FORM_W} / ${FORM_H}`, containerType: "inline-size" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/forms/kaufvertrag-privat.webp" alt="Kaufvertrag für ein gebrauchtes Kraftfahrzeug (TÜV SÜD)" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />

            {Object.keys(FIELDS).map((key) => {
              const [g, k] = FIELDS[key];
              return (
                <SheetInput
                  key={key}
                  id={key}
                  mono={key === "vin" || key === "zb2"}
                  value={g ? d[g][k] : d[k]}
                  onChange={(val) => setField(key, val)}
                  placeholder={key === "priceWords" && priceNum ? euroInWords(priceNum) : undefined}
                />
              );
            })}

            {Object.keys(CHECKS).map((key) => (
              <SheetCheck key={key} id={key} on={d[CHECKS[key][0]][key]} onToggle={() => toggle(key)} />
            ))}
          </div>
        </div>

        {/* ----------------------------- Side panel ----------------------------- */}
        <aside className="space-y-3 lg:sticky lg:top-[4.25rem]">
          <VehicleFilePanel
            contractId={contractId}
            vin={lookupVin}
            adId={adId}
            vehicleId={!lookupVin && !adId ? vehicleId : ""}
            draftVehicle={{ name: [d.car.maker, d.car.type].filter(Boolean).join(" "), vin, firstRegistration: d.car.firstRegistration, mileage: Number(d.car.mileage) || null }}
            onLoaded={onFileLoaded}
          />
        </aside>
      </div>
    </div>
  );
}
