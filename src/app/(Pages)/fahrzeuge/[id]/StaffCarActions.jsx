"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, FilePlus2, FileText, Loader2, RotateCcw } from "lucide-react";
import useSession from "@/app/(components)/useSession";
import { Field, Modal, api } from "@/app/(components)/sales/ui";
import { berlinDay } from "@/lib/sales";
import { confirmDialog } from "@/app/(components)/ConfirmHost";

/** Only visible for logged-in staff: start a contract or mark the car as sold. */
export default function StaffCarActions({ adId, name, sold }) {
  const user = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ buyerName: "", buyerPhone: "", date: berlinDay() });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;

  async function run(body) {
    setBusy(true);
    setError("");
    const res = await api("/api/fahrzeugakten/website", { method: "POST", body: { adId, name, ...body } });
    setBusy(false);
    if (!res.ok) {
      setError(res.data.error || "Aktion fehlgeschlagen.");
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <div className="card border-dashed border-brand-200 bg-brand-50/40 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-700">
        <BadgeCheck className="h-3.5 w-3.5" /> Mitarbeiter
      </p>
      {error ? <p className="mb-2 text-[12px] text-rose-700">{error}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {!sold ? (
          <>
            <Link href={`/dashboard/vertraege/neu?ad=${encodeURIComponent(adId)}`} className="btn btn-primary">
              <FilePlus2 /> Kaufvertrag
            </Link>
            <Link href={`/dashboard/vertraege/privat?ad=${encodeURIComponent(adId)}`} className="btn btn-secondary" title="Privater Kaufvertrag (TÜV-SÜD-Formular)">
              <FileText /> Privat
            </Link>
            <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary col-span-2">
              Als verkauft markieren
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={async () => (await confirmDialog({ title: "Wieder verfügbar", message: "Fahrzeug wieder als verfügbar zeigen?", confirmLabel: "Ja, verfügbar" })) && run({ action: "available" })}
            className="btn btn-secondary col-span-2"
          >
            {busy ? <Loader2 className="animate-spin" /> : <RotateCcw />} Wieder verfügbar
          </button>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Als verkauft markieren"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !form.buyerName.trim()}
              onClick={async () => {
                if (await run({ action: "sold", ...form })) setOpen(false);
              }}
            >
              {busy ? <Loader2 className="animate-spin" /> : null} Speichern
            </button>
          </>
        }
      >
        <p className="mb-3 text-[13px] text-body">Für Verkäufe ohne Vertrag im System. Käufer und Datum werden für Gewährleistung und Übersicht gebraucht.</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          <Field label="Käufer" id="ws-name" required className="col-span-2">
            <input id="ws-name" className="field" value={form.buyerName} onChange={(e) => setForm({ ...form, buyerName: e.target.value })} autoFocus />
          </Field>
          <Field label="Telefon" id="ws-phone">
            <input id="ws-phone" className="field" value={form.buyerPhone} onChange={(e) => setForm({ ...form, buyerPhone: e.target.value })} />
          </Field>
          <Field label="Verkauft am" id="ws-date">
            <input id="ws-date" type="date" className="field" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
