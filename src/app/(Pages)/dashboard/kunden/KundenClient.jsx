"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CarFront, Loader2, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { Drawer, ErrorNote, Field, Modal, Pill, Section, api, cx } from "@/app/(components)/sales/ui";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import { dateDE, formatEuro, mapsHref, remaining, telHref, warrantyInfo } from "@/lib/sales";

const EMPTY = { name: "", phone: "", email: "", street: "", zip: "", city: "", idNumber: "", notes: "" };

export default function KundenClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(sp.get("id") || "");
  const [detail, setDetail] = useState(null);
  const [edit, setEdit] = useState(null); // form object while editing / creating
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api(`/api/kunden${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`);
    setLoading(false);
    if (!res.ok) return setError(res.data.error || "Kunden konnten nicht geladen werden.");
    setError("");
    setList(res.data.customers || []);
  }, [debounced]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return setDetail(null);
    const res = await api(`/api/kunden/${id}`);
    if (!res.ok) return setError(res.data.error || "Kunde konnte nicht geladen werden.");
    setDetail(res.data);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => loadDetail(selected), 0);
    return () => clearTimeout(t);
  }, [selected, loadDetail]);

  function openCustomer(id) {
    setSelected(id);
    setEdit(null);
    router.replace(id ? `/dashboard/kunden?id=${id}` : "/dashboard/kunden", { scroll: false });
  }

  async function save() {
    setSaving(true);
    const isNew = !edit._id;
    const res = await api(isNew ? "/api/kunden" : `/api/kunden/${edit._id}`, { method: isNew ? "POST" : "PATCH", body: edit });
    setSaving(false);
    if (!res.ok) {
      setError(res.data.error || "Speichern fehlgeschlagen.");
      if (res.data.existingId && isNew) {
        setEdit(null);
        openCustomer(res.data.existingId);
      }
      return;
    }
    setEdit(null);
    load();
    if (isNew) openCustomer(res.data.customer._id);
    else loadDetail(edit._id);
  }

  async function removeCustomer() {
    const cust = detail?.customer;
    if (!cust) return;
    const n = detail?.contracts?.length || 0;
    const ok = await confirmDialog({
      title: "Kunde löschen",
      message: n
        ? `${cust.name} wirklich löschen?\nDie ${n} Kaufvertr${n === 1 ? "ag bleibt" : "äge bleiben"} erhalten – nur der Kundeneintrag wird entfernt.`
        : `${cust.name} wirklich löschen?`,
      confirmLabel: "Löschen",
      danger: true,
    });
    if (!ok) return;
    const res = await api(`/api/kunden/${cust._id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.data.error || "Kunde konnte nicht gelöscht werden.");
    openCustomer("");
    load();
  }

  const c = detail?.customer;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <div className="ind-plate flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <h1 className="ind-title">Kunden</h1>
          <p className="mt-0.5 text-[12.5px] text-muted">Käufer aus Kaufverträgen – jede Person nur einmal.</p>
        </div>
        <button type="button" onClick={() => setEdit({ ...EMPTY })} className="btn btn-primary">
          <Plus /> Kunde anlegen
        </button>
      </div>

      {error ? <ErrorNote onClose={() => setError("")}>{error}</ErrorNote> : null}

      <div className="card">
        <div className="border-b border-line p-3">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, Telefon, E-Mail, Ort …" className="field pl-8" />
          </div>
        </div>

        <div className="hidden md:block">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                <th className="py-2 pl-4 pr-3">Kunde</th>
                <th className="py-2 pr-3">Fahrzeug</th>
                <th className="py-2 pr-3">Telefon</th>
                <th className="py-2 pr-3">Adresse</th>
                <th className="py-2 pr-3">FIN</th>
                <th className="py-2 pr-4">Erstzulassung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((k) => {
                const car = k.vehicles?.[0];
                const more = (k.vehicles?.length || 0) - 1;
                const address = [k.street, [k.zip, k.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
                return (
                  <tr
                    key={k._id}
                    onClick={() => openCustomer(k._id)}
                    className={cx("cursor-pointer transition hover:bg-canvas/70", selected === k._id && "bg-brand-50/50")}
                  >
                    <td className="py-2.5 pl-4 pr-3 font-medium text-ink">{k.name}</td>
                    <td className="max-w-[240px] py-2.5 pr-3">
                      <span className="block truncate text-ink">{car?.name || "–"}</span>
                      {more > 0 ? <span className="block text-[11px] text-muted">+ {more} weitere{more === 1 ? "s" : ""} Fahrzeug{more === 1 ? "" : "e"}</span> : null}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums">{k.phone || "–"}</td>
                    <td className="max-w-[260px] truncate py-2.5 pr-3">{address || "–"}</td>
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11.5px] tracking-[0.03em] text-[#3a414a]">{car?.vin || "–"}</td>
                    <td className="whitespace-nowrap py-2.5 pr-4 tabular-nums">{car?.firstRegistration || "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="divide-y divide-line md:hidden">
          {list.map((k) => (
            <li key={k._id}>
              <button type="button" onClick={() => openCustomer(k._id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{k.name}</span>
                  <span className="block truncate text-[12px] text-ink">{k.vehicles?.[0]?.name || "–"}</span>
                  <span className="block truncate text-[12px] text-muted">{[k.phone, [k.street, k.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                  {k.vehicles?.[0]?.vin ? (
                    <span className="block truncate font-mono text-[11px] text-muted">
                      {k.vehicles[0].vin}
                      {k.vehicles[0].firstRegistration ? ` · EZ ${k.vehicles[0].firstRegistration}` : ""}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!list.length ? (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-[13px] text-muted">
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Users className="h-6 w-6 text-line-strong" />}
            {loading
              ? "Kunden werden geladen …"
              : debounced
                ? "Kein Kunde gefunden."
                : "Noch keine Kunden – sie entstehen automatisch mit dem ersten Kaufvertrag."}
          </div>
        ) : null}
      </div>

      {/* Detail */}
      <Drawer
        open={Boolean(selected) && !edit}
        onClose={() => openCustomer("")}
        title={c?.name || "Kunde"}
        subtitle={c ? `${c.source === "manuell" ? "Von Hand angelegt" : "Aus Kaufvertrag"} · seit ${dateDE(c.createdAt)}` : ""}
        actions={
          c ? (
            <div className="flex gap-1.5">
              <button type="button" onClick={removeCustomer} className="btn btn-secondary btn-sm text-rose-700" title="Kunde löschen">
                <Trash2 /> Löschen
              </button>
              <button type="button" onClick={() => setEdit({ ...c })} className="btn btn-secondary btn-sm">
                <Pencil /> Bearbeiten
              </button>
            </div>
          ) : null
        }
      >
        {!c ? (
          <div className="flex items-center gap-2 p-4 text-[13px] text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> wird geladen …
          </div>
        ) : (
          <>
            <Section title="Kontakt">
              <div className="space-y-1.5 text-[13px]">
                {c.phone ? (
                  <a href={telHref(c.phone)} className="flex items-center gap-2 text-ink hover:text-brand-700">
                    <Phone className="h-3.5 w-3.5 text-muted" /> {c.phone}
                  </a>
                ) : null}
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="flex items-center gap-2 break-all text-ink hover:text-brand-700">
                    <Mail className="h-3.5 w-3.5 text-muted" /> {c.email}
                  </a>
                ) : null}
                {c.street || c.city ? (
                  <a
                    href={mapsHref([c.street, `${c.zip} ${c.city}`])}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-ink hover:text-brand-700"
                  >
                    <MapPin className="h-3.5 w-3.5 text-muted" />{" "}
                    {[c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
                  </a>
                ) : null}
                {c.idNumber ? <p className="text-muted">Ausweis-Nr. {c.idNumber}</p> : null}
                {c.notes ? <p className="whitespace-pre-line rounded-md bg-canvas px-2.5 py-2 text-[12.5px] text-body">{c.notes}</p> : null}
              </div>
            </Section>

            <Section title={`Gekaufte Fahrzeuge (${(detail.vehicles || []).length})`}>
              {(detail.vehicles || []).length ? (
                <ul className="space-y-2">
                  {(detail.vehicles || []).map((v) => {
                    const w = v.current && v.warrantyUntil ? warrantyInfo(v.warrantyUntil) : null;
                    return (
                      <li key={v._id}>
                        <Link
                          href={`/dashboard/fahrzeugverwaltung?id=${v._id}`}
                          className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 hover:border-brand-200"
                        >
                          <CarFront className="h-4 w-4 shrink-0 text-muted" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-ink">{v.name}</span>
                            <span className="block font-mono text-[11px] text-muted">{v.vin || "ohne FIN"}</span>
                          </span>
                          {w ? <Pill tone={w.active ? "green" : "slate"}>{w.active ? `${w.days} Tage` : "abgelaufen"}</Pill> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">Keine Fahrzeuge.</p>
              )}
            </Section>

            <Section title={`Verträge (${(detail.contracts || []).length})`}>
              {(detail.contracts || []).length ? (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {(detail.contracts || []).map((k) => (
                    <li key={k._id}>
                      <Link
                        href={`/dashboard/vertraege/${k._id}`}
                        className="flex items-center gap-3 px-3 py-2 text-[13px] hover:bg-canvas"
                      >
                        <span className={cx("font-semibold tabular-nums text-ink", k.status === "cancelled" && "text-muted line-through")}>
                          {k.number}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-muted">{k.vehicleName}</span>
                        <span className="tabular-nums text-ink">{formatEuro(k.total)}</span>
                        {k.status === "cancelled" ? (
                          <Pill tone="red">Storniert</Pill>
                        ) : k.paid ? (
                          <Pill tone="green">Bezahlt</Pill>
                        ) : (
                          <Pill tone="amber">{formatEuro(remaining(k.total, k.deposit))}</Pill>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">Keine Verträge.</p>
              )}
            </Section>
          </>
        )}
      </Drawer>

      {/* Create / edit – only mounted while a form is open */}
      {edit ? <CustomerFormModal edit={edit} setEdit={setEdit} onSave={save} saving={saving} /> : null}

    </div>
  );
}

/** Create / edit form – `edit` is never null here. */
function CustomerFormModal({ edit, setEdit, onSave, saving }) {
  return (
    <Modal
      open
      onClose={() => setEdit(null)}
      title={edit._id ? "Kunde bearbeiten" : "Kunde anlegen"}
      width="max-w-lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => setEdit(null)}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave} disabled={saving || !String(edit.name || "").trim()}>
            {saving ? <Loader2 className="animate-spin" /> : null} Speichern
          </button>
        </>
      }
    >
      {
        <div className="grid grid-cols-6 gap-x-3 gap-y-2.5">
          <Field label="Name" id="k-name" required className="col-span-6">
            <input id="k-name" className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          </Field>
          <Field label="Telefon" id="k-phone" className="col-span-6 sm:col-span-3">
            <input id="k-phone" className="field" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
          </Field>
          <Field label="E-Mail" id="k-mail" className="col-span-6 sm:col-span-3">
            <input
              id="k-mail"
              type="email"
              className="field"
              value={edit.email}
              onChange={(e) => setEdit({ ...edit, email: e.target.value })}
            />
          </Field>
          <Field label="Straße, Nr." id="k-street" className="col-span-6">
            <input id="k-street" className="field" value={edit.street} onChange={(e) => setEdit({ ...edit, street: e.target.value })} />
          </Field>
          <Field label="PLZ" id="k-zip" className="col-span-2">
            <input id="k-zip" className="field" value={edit.zip} onChange={(e) => setEdit({ ...edit, zip: e.target.value })} />
          </Field>
          <Field label="Ort" id="k-city" className="col-span-4">
            <input id="k-city" className="field" value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />
          </Field>
          <Field label="Ausweis-Nr." id="k-id" className="col-span-6 sm:col-span-3">
            <input
              id="k-id"
              className="field uppercase"
              value={edit.idNumber}
              onChange={(e) => setEdit({ ...edit, idNumber: e.target.value.toUpperCase() })}
            />
          </Field>
          <Field label="Notiz" id="k-notes" className="col-span-6">
            <textarea
              id="k-notes"
              rows={2}
              className="field"
              value={edit.notes}
              onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
            />
          </Field>
        </div>
      }
    </Modal>
  );
}
