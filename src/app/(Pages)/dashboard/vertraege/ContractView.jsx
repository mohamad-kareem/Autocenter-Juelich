"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  CarFront,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Printer,
  RotateCcw,
  Trash2,
  User,
} from "lucide-react";
import { ErrorNote, Modal, Pill, api, cx } from "@/app/(components)/sales/ui";
import { berlinDay, buyerAddress, dateDE, formatEuro, isEmail, paymentLabel, remaining, telHref, warrantyInfo, addMonthsDay } from "@/lib/sales";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import ContractActionsMenu from "./ContractActionsMenu";
import RegistrationDocumentButtons from "./RegistrationDocumentButtons";

const dtFmt = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function ContractView({ contract: initial, isAdmin, vehicleSoldHere, handedOverAt }) {
  const router = useRouter();
  const frame = useRef(null);
  const [c, setC] = useState(initial);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mailOpen, setMailOpen] = useState(false);
  const [mailTo, setMailTo] = useState(initial.buyer.email || "");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [freeNumber, setFreeNumber] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [delFree, setDelFree] = useState(true);
  const [delAvailable, setDelAvailable] = useState(true);
  const [cancelReason, setCancelReason] = useState("");
  const [makeAvailable, setMakeAvailable] = useState(true);
  const [paidAt, setPaidAt] = useState(berlinDay());
  const [pdfKey, setPdfKey] = useState(0);

  const isDraft = c.status === "draft";
  const isCancelled = c.status === "cancelled";
  const rest = remaining(c.total, c.deposit);
  const pdfUrl = `/api/vertraege/${c._id}/pdf?v=${encodeURIComponent(c.updatedAt || "")}-${pdfKey}`;
  const backHref = isAdmin && (c.archived || (c.year && c.year < Number(berlinDay().slice(0, 4)))) ? "/dashboard/archiv" : "/dashboard/vertraege";
  const warranty = c.warranty === "12m" && !isDraft ? warrantyInfo(addMonthsDay(c.date, 12)) : null;

  async function patch(body, key) {
    setBusy(key);
    setError("");
    const res = await api(`/api/vertraege/${c._id}`, { method: "PATCH", body });
    setBusy("");
    if (!res.ok) {
      setError(res.data.error || "Aktion fehlgeschlagen.");
      return null;
    }
    return res.data;
  }

  async function toggleArchive() {
    const archived = !c.archived;
    if (
      archived &&
      !(await confirmDialog({ title: "Vertrag archivieren", message: "Der Vertrag verschwindet aus den Kaufverträgen und liegt danach im Archiv.", confirmLabel: "Archivieren" }))
    )
      return;
    const data = await patch({ action: "archive", archived }, "archive");
    if (!data?.contract) return;
    setC(data.contract);
    setNotice(archived ? "Vertrag archiviert – er liegt jetzt im Archiv." : "Vertrag aus dem Archiv geholt – er steht wieder bei den Kaufverträgen.");
    router.refresh();
  }

  async function setPaid(paid) {
    const data = await patch({ action: "paid", paid, paidAt }, "paid");
    if (data?.contract) setC(data.contract);
  }

  async function cancel() {
    const data = await patch({ action: "cancel", reason: cancelReason, makeAvailable, freeNumber }, "cancel");
    if (data?.contract) {
      setC(data.contract);
      setCancelOpen(false);
      setPdfKey((k) => k + 1);
      setNotice(makeAvailable ? "Vertrag storniert – das Fahrzeug ist wieder verfügbar." : "Vertrag storniert.");
      router.refresh();
    }
  }

  async function sendMail() {
    setBusy("mail");
    setError("");
    const res = await api(`/api/vertraege/${c._id}/email`, { method: "POST", body: { to: mailTo } });
    setBusy("");
    if (!res.ok) {
      setError(res.data.error || "E-Mail konnte nicht gesendet werden.");
      setMailOpen(false);
      return;
    }
    setMailOpen(false);
    setNotice(`Der Vertrag wurde an ${res.data.to} gesendet.`);
  }

  async function uncancel() {
    if (!(await confirmDialog({ title: "Storno aufheben", message: "Der Vertrag wird wieder gültig und das Fahrzeug wieder als verkauft markiert.", confirmLabel: "Storno aufheben" }))) return;
    const before = c.number || c.formerNumber;
    const data = await patch({ action: "uncancel" }, "uncancel");
    if (!data?.contract) return;
    setC(data.contract);
    setPdfKey((k) => k + 1);
    setNotice(
      before && data.contract.number !== before
        ? `Storno aufgehoben. ${before} war schon vergeben – der Vertrag hat jetzt die Nummer ${data.contract.number}.`
        : `Storno aufgehoben – ${data.contract.number} ist wieder gültig.`,
    );
    router.refresh();
  }

  async function removeContract() {
    setBusy("delete");
    const res = await api(`/api/vertraege/${c._id}?freeNumber=${delFree && c.number ? 1 : 0}&available=${delAvailable ? 1 : 0}`, {
      method: "DELETE",
    });
    setBusy("");
    if (!res.ok) {
      setDeleteOpen(false);
      return setError(res.data.error || "Vertrag konnte nicht gelöscht werden.");
    }
    router.push("/dashboard/vertraege");
    router.refresh();
  }

  async function discardDraft() {
    if (!(await confirmDialog("Diesen Entwurf verwerfen?"))) return;
    setBusy("discard");
    const res = await api(`/api/vertraege/${c._id}`, { method: "DELETE" });
    setBusy("");
    if (!res.ok) return setError(res.data.error || "Entwurf konnte nicht verworfen werden.");
    router.push("/dashboard/vertraege?tab=drafts");
    router.refresh();
  }

  function print() {
    try {
      const win = frame.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      /* cross-origin viewer – fall back to a new tab */
    }
    window.open(pdfUrl, "_blank");
  }

  const adminActions = [
    { label: c.archived ? "Zurückholen" : "Archivieren", icon: c.archived ? ArchiveRestore : Archive, run: toggleArchive },
    isCancelled
      ? { label: "Storno aufheben", icon: RotateCcw, run: uncancel }
      : { label: "Stornieren", icon: Ban, run: () => setCancelOpen(true), danger: true },
    { label: "Löschen", icon: Trash2, run: () => setDeleteOpen(true), danger: true },
  ];

  return (
    <div className="mx-auto max-w-[1280px]">
      {/* Action bar */}
      <div className="sticky top-14 z-20 lg:top-0 mb-4 ind-stickybar rounded-b-[4px] border-x border-[#a9b0b9] flex flex-wrap items-center gap-2 px-4 py-2.5">
        <Link href={backHref} className="rounded-md p-1.5 text-muted hover:bg-white hover:text-ink" aria-label="Zurück">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="mr-auto flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[15px] font-semibold text-ink">
            {isDraft ? "Entwurf" : c.number || <span className="text-muted line-through">{c.formerNumber}</span>}
          </h1>
          {isCancelled ? (
            <Pill tone="red">Storniert</Pill>
          ) : isDraft ? (
            <Pill>Entwurf</Pill>
          ) : c.paid ? (
            <Pill tone="green">Bezahlt</Pill>
          ) : (
            <Pill tone="amber">Restbetrag offen</Pill>
          )}
          {c.archived ? <Pill>Archiviert</Pill> : null}
        </div>

        {isDraft ? (
          <>
            <RegistrationDocumentButtons key={c._id} buyer={c.buyer} vehicle={c.vehicle} />
            <button type="button" onClick={discardDraft} disabled={Boolean(busy)} className="btn btn-secondary">
              <Trash2 /> Verwerfen
            </button>
            <Link href={`/dashboard/vertraege/${c._id}/bearbeiten`} className="btn btn-primary">
              <Pencil /> Weiter bearbeiten
            </Link>
          </>
        ) : (
          <>
            <button type="button" onClick={print} className="btn btn-secondary">
              <Printer /> <span className="hidden sm:inline">Drucken</span>
            </button>
            <a href={`/api/vertraege/${c._id}/pdf?download=1`} className="btn btn-secondary">
              <Download /> <span className="hidden sm:inline">PDF</span>
            </a>
            <RegistrationDocumentButtons key={c._id} buyer={c.buyer} vehicle={c.vehicle} />
            <button type="button" onClick={() => setMailOpen(true)} className="btn btn-secondary">
              <Mail /> <span className="hidden sm:inline">An Käufer senden</span>
            </button>
            <Link href={`/dashboard/vertraege/${c._id}/bearbeiten`} className="btn btn-primary">
              <Pencil /> Bearbeiten
            </Link>
            {isAdmin ? (
              <ContractActionsMenu actions={adminActions} pending={["archive", "uncancel", "cancel", "delete"].includes(busy)} />
            ) : null}
          </>
        )}
      </div>

      <div className="mb-3 space-y-2">
        {error ? <ErrorNote onClose={() => setError("")}>{error}</ErrorNote> : null}
        {notice ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> {notice}
          </div>
        ) : null}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* PDF */}
        <div className="card overflow-hidden">
          <iframe
            ref={frame}
            key={pdfKey}
            src={`${pdfUrl}#view=FitH&toolbar=0`}
            title="Kaufvertrag"
            className="hidden aspect-[210/297] w-full bg-canvas sm:block"
          />
          <div className="p-4 sm:hidden">
            <p className="text-[13px] text-muted">Der Vertrag als PDF:</p>
            <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn btn-primary mt-2 w-full">
              <ExternalLink /> PDF öffnen
            </a>
          </div>
        </div>

        {/* Side */}
        <aside className="space-y-3 lg:sticky lg:top-[4.25rem]">
          {isCancelled ? (
            <div className="card border-rose-200 bg-rose-50/60 p-4 text-[13px]">
              <p className="font-semibold text-rose-800">Storniert</p>
              <p className="mt-1 text-rose-800/80">
                {c.cancelledAt ? dtFmt.format(new Date(c.cancelledAt)) : ""} · {c.cancelledBy}
              </p>
              {c.cancelReason ? <p className="mt-1.5 text-ink">{c.cancelReason}</p> : null}
            </div>
          ) : null}

          {/* Payment */}
          <div className="card p-4">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Zahlung</p>
            <dl className="space-y-1 text-[13px]">
              <Row label="Gesamtpreis" value={formatEuro(c.total)} strong />
              <Row label="Anzahlung" value={formatEuro(c.deposit)} />
              <Row label="Restbetrag" value={formatEuro(rest)} />
              <Row label="Zahlungsart" value={paymentLabel(c.paymentMethod)} />
            </dl>
            {c.status === "active" ? (
              <div className="mt-3 border-t border-line pt-3">
                {c.paid ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> Bezahlt am {dateDE(c.paidAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPaid(false)}
                      disabled={busy === "paid"}
                      className="text-[12px] text-muted hover:text-ink"
                    >
                      Zurücksetzen
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={paidAt}
                      onChange={(e) => setPaidAt(e.target.value)}
                      className="field w-[140px]"
                      aria-label="Bezahlt am"
                    />
                    <button type="button" onClick={() => setPaid(true)} disabled={busy === "paid"} className="btn btn-primary flex-1">
                      {busy === "paid" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Bezahlt
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Buyer */}
          <div className="card p-4 text-[13px]">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Käufer</p>
              {c.customerId ? (
                <Link href={`/dashboard/kunden?id=${c.customerId}`} className="link inline-flex items-center gap-1 text-[12px]">
                  <User className="h-3.5 w-3.5" /> Kunde
                </Link>
              ) : null}
            </div>
            <p className="font-semibold text-ink">{c.buyer.name || "–"}</p>
            {buyerAddress(c.buyer) ? <p className="text-muted">{buyerAddress(c.buyer)}</p> : null}
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              {c.buyer.phone ? (
                <a href={telHref(c.buyer.phone)} className="link inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {c.buyer.phone}
                </a>
              ) : null}
              {c.buyer.email ? (
                <a href={`mailto:${c.buyer.email}`} className="link inline-flex items-center gap-1 break-all">
                  <Mail className="h-3.5 w-3.5" /> {c.buyer.email}
                </a>
              ) : null}
            </div>
          </div>

          {/* Vehicle */}
          <div className="card p-4 text-[13px]">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Fahrzeug</p>
              {c.vehicleId ? (
                <Link href={`/dashboard/fahrzeugverwaltung?id=${c.vehicleId}`} className="link inline-flex items-center gap-1 text-[12px]">
                  <CarFront className="h-3.5 w-3.5" /> Fahrzeugakte
                </Link>
              ) : null}
            </div>
            <p className="font-semibold text-ink">{c.vehicle.name || "–"}</p>
            {c.vehicle.vin ? <p className="font-mono text-[12px] text-muted">{c.vehicle.vin}</p> : null}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {warranty ? <Pill tone={warranty.active ? "green" : "slate"}>{warranty.label}</Pill> : null}
              {!isDraft && vehicleSoldHere ? (
                handedOverAt ? (
                  <Pill tone="green">Übergeben {dateDE(handedOverAt)}</Pill>
                ) : (
                  <Pill tone="amber">Noch nicht übergeben</Pill>
                )
              ) : null}
            </div>
          </div>

        </aside>
      </div>

      {/* E-mail */}
      <Modal
        open={mailOpen}
        onClose={() => setMailOpen(false)}
        title="Vertrag per E-Mail senden"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setMailOpen(false)}>
              Abbrechen
            </button>
            <button type="button" className="btn btn-primary" onClick={sendMail} disabled={busy === "mail" || !isEmail(mailTo)}>
              {busy === "mail" ? <Loader2 className="animate-spin" /> : <Mail />} Senden
            </button>
          </>
        }
      >
        <label htmlFor="mail-to" className="mb-1 block text-[12px] text-muted">
          Empfänger
        </label>
        <input
          id="mail-to"
          type="email"
          className="field"
          value={mailTo}
          onChange={(e) => setMailTo(e.target.value.replace(/\s/g, ""))}
          placeholder="name@beispiel.de"
        />
        {mailTo && !isEmail(mailTo) ? <p className="mt-1 text-[12px] text-rose-700">Bitte eine gültige E-Mail-Adresse eingeben (name@beispiel.de).</p> : null}
        <p className="mt-2 text-[12px] text-muted">Der Kaufvertrag {c.number} wird als PDF angehängt.</p>
      </Modal>

      {/* Cancel */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Vertrag ${c.number} stornieren`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCancelOpen(false)}>
              Abbrechen
            </button>
            <button type="button" className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={cancel} disabled={busy === "cancel"}>
              {busy === "cancel" ? <Loader2 className="animate-spin" /> : <Ban />} Stornieren
            </button>
          </>
        }
      >
        <p className="text-[13px] text-body">Der Vertrag bleibt in der Liste und wird als „Storniert“ gekennzeichnet.</p>
        <p className="mb-1.5 mt-3 text-[12px] text-muted">Nummer {c.number}</p>
        <div className="grid gap-1.5">
          {[
            { v: false, t: "Nummer behalten", d: "Der nächste Vertrag bekommt wie gewohnt die nächste Nummer." },
            { v: true, t: "Nummer wieder vergeben", d: `Der nächste Vertrag bekommt ${c.number}.` },
          ].map((o) => (
            <label
              key={String(o.v)}
              className={cx(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-[13px]",
                freeNumber === o.v ? "border-brand-500 bg-brand-50/40" : "border-line",
              )}
            >
              <input
                type="radio"
                name="free-number"
                checked={freeNumber === o.v}
                onChange={() => setFreeNumber(o.v)}
                className="mt-0.5 h-4 w-4 accent-brand-600"
              />
              <span>
                <span className="font-medium text-ink">{o.t}</span>
                <span className="block text-[12px] text-muted">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
        <label htmlFor="cancel-reason" className="mb-1 mt-3 block text-[12px] text-muted">
          Grund (optional)
        </label>
        <input
          id="cancel-reason"
          className="field"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="z. B. Kunde ist zurückgetreten"
        />
        {vehicleSoldHere ? (
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-3 text-[13px]">
            <input
              type="checkbox"
              checked={makeAvailable}
              onChange={(e) => setMakeAvailable(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-brand-600"
            />
            <span>
              <span className="font-medium text-ink">Fahrzeug wieder verfügbar machen</span>
              <span className="block text-[12px] text-muted">Fahrzeugakte und Website zeigen das Auto wieder als verfügbar.</span>
            </span>
          </label>
        ) : null}
      </Modal>

      {/* Delete */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Vertrag ${c.number || c.formerNumber || ""} löschen`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(false)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn bg-rose-600 text-white hover:bg-rose-700"
              onClick={removeContract}
              disabled={busy === "delete"}
            >
              {busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} Endgültig löschen
            </button>
          </>
        }
      >
        <p className="text-[13px] text-body">
          Der Vertrag wird komplett entfernt und kann nicht wiederhergestellt werden. Offene Aufgaben dazu werden gelöscht.
        </p>
        <div className="mt-3 space-y-2">
          {c.number ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-3 text-[13px]">
              <input
                type="checkbox"
                checked={delFree}
                onChange={(e) => setDelFree(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-brand-600"
              />
              <span>
                <span className="font-medium text-ink">Nummer {c.number} wieder vergeben</span>
                <span className="block text-[12px] text-muted">Sonst fehlt die Nummer in der Reihe.</span>
              </span>
            </label>
          ) : null}
          {vehicleSoldHere ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-3 text-[13px]">
              <input
                type="checkbox"
                checked={delAvailable}
                onChange={(e) => setDelAvailable(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-brand-600"
              />
              <span>
                <span className="font-medium text-ink">Fahrzeug wieder verfügbar machen</span>
                <span className="block text-[12px] text-muted">Sonst bleibt das Auto als verkauft markiert (ohne Vertrag).</span>
              </span>
            </label>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("tabular-nums text-ink", strong && "text-[15px] font-bold")}>{value}</dd>
    </div>
  );
}
