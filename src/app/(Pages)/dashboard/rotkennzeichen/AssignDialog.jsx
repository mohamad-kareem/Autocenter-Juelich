"use client";

// "Fahrzeuge wählen": assign cars to red plates. Everything is a draft until "Speichern".

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Loader2, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import PlateBadge from "./PlateBadge";
import { Segmented, api, cx } from "@/app/(components)/sales/ui";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import { ROTBUCH_MAX } from "@/lib/redPlates";

const clone = (vehicles) =>
  Object.fromEntries(vehicles.map((v) => [v._id, { redPlates: v.redPlates.map((r) => ({ ...r })), purchaseDate: v.purchaseDate || "" }]));

export default function AssignDialog({ plates, vehicles, onClose, onSaved, onPlatesChanged, toast }) {
  const [draft, setDraft] = useState(() => clone(vehicles));
  const [plateId, setPlateId] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [newPlate, setNewPlate] = useState("");
  const [addingPlate, setAddingPlate] = useState(false);

  useEffect(() => {
    // Escape discards – unless our confirmation panel is open on top
    const onKey = (e) => e.key === "Escape" && !document.querySelector('[role="alertdialog"]') && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const plate = plates.find((p) => p._id === plateId) || null;
  const plateNumber = plate?.number ?? "";
  const plateName = (id) => plates.find((p) => p._id === id)?.number || "?";

  const stats = (pid) => {
    let cars = 0;
    let nrs = 0;
    for (const d of Object.values(draft)) {
      const r = d.redPlates.find((x) => x.plateId === pid);
      if (r) {
        cars++;
        if (r.nr != null) nrs++;
      }
    }
    return { cars, nrs };
  };

  const usedNrs = useMemo(() => {
    const m = new Map();
    for (const [vid, d] of Object.entries(draft)) {
      const r = d.redPlates.find((x) => x.plateId === plateId);
      if (r?.nr != null) m.set(r.nr, vid);
    }
    return m;
  }, [draft, plateId]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return vehicles
      .map((v) => ({ ...v, d: draft[v._id] }))
      .filter((v) => {
        const assigned = v.d.redPlates.some((r) => r.plateId === plateId);
        if (filter === "yes" && !assigned) return false;
        if (filter === "no" && assigned) return false;
        return !term || v.name.toLowerCase().includes(term) || v.vin.toLowerCase().includes(term);
      })
      .sort((a, b) => {
        const aa = a.d.redPlates.some((r) => r.plateId === plateId) ? 0 : 1;
        const bb = b.d.redPlates.some((r) => r.plateId === plateId) ? 0 : 1;
        return aa - bb || (a.name || "").localeCompare(b.name || "", "de");
      });
  }, [vehicles, draft, plateId, q, filter]);

  const update = (vid, fn) => setDraft((d) => ({ ...d, [vid]: fn({ ...d[vid], redPlates: d[vid].redPlates.map((r) => ({ ...r })) }) }));

  function toggle(vid) {
    update(vid, (d) => {
      const has = d.redPlates.some((r) => r.plateId === plateId);
      d.redPlates = has ? d.redPlates.filter((r) => r.plateId !== plateId) : [...d.redPlates, { plateId, nr: null }];
      return d;
    });
  }

  function setNr(vid, nr) {
    update(vid, (d) => {
      d.redPlates = d.redPlates.map((r) => (r.plateId === plateId ? { ...r, nr: nr === "" ? null : Number(nr) } : r));
      return d;
    });
  }

  async function resetBook() {
    const n = stats(plateId).cars;
    const ok = await confirmDialog({
      title: `Neues Rotbuch für ${plateNumber}?`,
      message: `Das Kennzeichen und alle Rotbuch-Nummern werden bei ${n} Fahrzeug(en) entfernt.\nFahrzeuge mit weiteren Kennzeichen behalten diese.\nWirksam erst nach „Speichern“.`,
      confirmLabel: "Zurücksetzen",
      danger: true,
    });
    if (!ok) return;
    setDraft((d) =>
      Object.fromEntries(Object.entries(d).map(([vid, x]) => [vid, { ...x, redPlates: x.redPlates.filter((r) => r.plateId !== plateId) }])),
    );
    toast(`Rotbuch ${plateNumber} zurückgesetzt – mit „Speichern“ übernehmen`);
  }

  async function save() {
    // first problem only, same rules as the server
    const seen = new Map();
    for (const v of vehicles) {
      for (const r of draft[v._id].redPlates) {
        if (r.nr == null) continue;
        const label = v.name || v.vin || "Fahrzeug";
        if (!Number.isInteger(r.nr) || r.nr < 1 || r.nr > ROTBUCH_MAX) return toast(`${label}: Rotbuch-Nr. (${plateName(r.plateId)}) muss zwischen 1 und ${ROTBUCH_MAX} liegen.`, "error");
        const key = `${r.plateId}:${r.nr}`;
        if (seen.has(key)) return toast(`Rotbuch-Nr. ${r.nr} (${plateName(r.plateId)}) ist doppelt vergeben.`, "error");
        seen.set(key, true);
      }
    }
    const changes = vehicles
      .filter((v) => {
        const d = draft[v._id];
        return JSON.stringify(d.redPlates) !== JSON.stringify(v.redPlates) || d.purchaseDate !== (v.purchaseDate || "");
      })
      .map((v) => ({ _id: v._id, ...draft[v._id] }));
    if (!changes.length) return onClose();
    setSaving(true);
    const res = await api("/api/rotkennzeichen/zuordnung", { method: "PUT", body: { changes } });
    setSaving(false);
    if (!res.ok) return toast(res.data.error || "Fehler beim Speichern", "error");
    toast("Rotbuch aktualisiert");
    onSaved();
  }

  async function addPlate(e) {
    e.preventDefault();
    if (!newPlate.trim()) return;
    setAddingPlate(true);
    const res = await api("/api/rotkennzeichen/plates", { method: "POST", body: { number: newPlate } });
    setAddingPlate(false);
    if (!res.ok) return toast(res.data.error || "Kennzeichen konnte nicht gespeichert werden.", "error");
    setNewPlate("");
    onPlatesChanged();
  }

  async function removePlate(p) {
    if (!(await confirmDialog(`Kennzeichen ${p.number} entfernen?`))) return;
    const res = await api(`/api/rotkennzeichen/plates/${p._id}`, { method: "DELETE" });
    if (!res.ok) return toast(res.data.error || "Kennzeichen konnte nicht entfernt werden.", "error");
    onPlatesChanged();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-0 sm:p-6">
      <button type="button" aria-label="Abbrechen" onClick={onClose} className="absolute inset-0 bg-navy-950/40" />
      <div className="animate-pop-in relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden bg-white shadow-float sm:max-h-[calc(100vh-3rem)] sm:rounded-xl">
        {!plate ? (
          /* ------------------------- step 1 ------------------------- */
          <>
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Kennzeichen wählen</h2>
                <p className="text-[12px] text-muted">Welches Rotbuch möchten Sie bearbeiten?</p>
              </div>
              <button type="button" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-canvas hover:text-ink" aria-label="Schließen">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="scroll-slim flex-1 overflow-y-auto p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {plates.map((p) => {
                  const s = stats(p._id);
                  return (
                    <div key={p._id} className="group relative rounded-xl border border-line p-4 transition hover:border-brand-300 hover:shadow-card-hover">
                      <button
                        type="button"
                        onClick={() => removePlate(p)}
                        className="absolute right-2 top-2 rounded p-1 text-line-strong opacity-0 transition hover:text-rose-600 group-hover:opacity-100"
                        title="Kennzeichen entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <PlateBadge number={p.number} size="lg" active={false} />
                      <p className="mt-3 text-[12.5px] text-muted">
                        {s.cars} Fahrzeug(e) · {s.nrs} / {ROTBUCH_MAX} Rotbuch-Nummern
                      </p>
                      <button type="button" onClick={() => setPlateId(p._id)} className="btn btn-secondary mt-3 w-full">
                        Dieses Kennzeichen bearbeiten
                      </button>
                    </div>
                  );
                })}
                <form onSubmit={addPlate} className="flex flex-col justify-center gap-2 rounded-xl border border-dashed border-line-strong p-4">
                  <p className="text-[12.5px] font-medium text-ink">Neues rotes Kennzeichen</p>
                  <input value={newPlate} onChange={(e) => setNewPlate(e.target.value.toUpperCase())} placeholder="z. B. DN-06123" className="field font-mono" />
                  <button type="submit" disabled={addingPlate || !newPlate.trim()} className="btn btn-secondary">
                    {addingPlate ? <Loader2 className="animate-spin" /> : <Plus />} Hinzufügen
                  </button>
                </form>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-line bg-canvas/50 px-5 py-3">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Abbrechen
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null} Speichern
              </button>
            </div>
          </>
        ) : (
          /* ------------------------- step 2 ------------------------- */
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <PlateBadge number={plateNumber} size="md" />
              <span className="text-[12px] text-muted">
                {stats(plateId).cars} Fzg. · {stats(plateId).nrs}/{ROTBUCH_MAX} Nr.
              </span>
              <button type="button" onClick={() => setPlateId("")} className="btn btn-secondary btn-sm">
                <ArrowLeftRight /> Wechseln
              </button>
              <div className="relative ml-auto min-w-[200px] flex-1 sm:max-w-[260px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Fahrzeug oder FIN suchen …" className="field pl-8" />
              </div>
              <Segmented
                size="sm"
                value={filter}
                onChange={setFilter}
                options={[
                  { key: "all", label: "Alle" },
                  { key: "yes", label: "Zugeordnet" },
                  { key: "no", label: "Nicht zugeordnet" },
                ]}
              />
              <button type="button" onClick={resetBook} className="btn btn-secondary btn-sm text-rose-700">
                <RotateCcw /> Neues Rotbuch – zurücksetzen
              </button>
              <button type="button" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-canvas hover:text-ink" aria-label="Schließen">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="scroll-slim flex-1 overflow-auto">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 z-10 bg-[#f5f6f8]">
                  <tr className="text-left text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                    <th className="w-[110px] border-b border-line py-2 pl-4 pr-3">Zugeordnet</th>
                    <th className="border-b border-line py-2 pr-3">Fahrzeug</th>
                    <th className="border-b border-line py-2 pr-3">Weiteres Kennzeichen</th>
                    <th className="w-[110px] border-b border-line py-2 pr-3">Rotbuch-Nr.</th>
                    <th className="w-[150px] border-b border-line py-2 pr-4">Ankaufdatum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((v) => {
                    const mine = v.d.redPlates.find((r) => r.plateId === plateId);
                    const others = v.d.redPlates.filter((r) => r.plateId !== plateId);
                    return (
                      <tr key={v._id} className={cx(mine ? "bg-emerald-50/60" : "bg-white")}>
                        <td className="py-2 pl-4 pr-3">
                          <label className="inline-flex cursor-pointer items-center gap-2">
                            <input type="checkbox" checked={Boolean(mine)} onChange={() => toggle(v._id)} className="h-4 w-4 accent-emerald-600" />
                            <span className={cx("text-[12px] font-medium", mine ? "text-emerald-700" : "text-muted")}>{mine ? "Ja" : "Nein"}</span>
                          </label>
                        </td>
                        <td className="py-2 pr-3">
                          <span className="block font-medium text-ink">{v.name || "Unbekanntes Fahrzeug"}</span>
                          <span className="block font-mono text-[11px] text-muted">{v.vin || "–"}</span>
                        </td>
                        <td className="py-2 pr-3 text-[12px]">
                          {others.length ? (
                            <span className="flex flex-wrap items-center gap-1.5">
                              {others.map((r) => (
                                <span key={r.plateId} className="inline-flex items-center gap-1">
                                  <span className="text-muted">auch</span>
                                  <PlateBadge number={plateName(r.plateId)} size="xs" active={false} />
                                  <span className="text-muted">· Nr. {r.nr ?? "–"}</span>
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted">–</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {mine ? (
                            <select value={mine.nr ?? ""} onChange={(e) => setNr(v._id, e.target.value)} className="field h-8 w-[84px]">
                              <option value="">–</option>
                              {Array.from({ length: ROTBUCH_MAX }, (_, i) => i + 1).map((n) => {
                                const taken = usedNrs.has(n) && usedNrs.get(n) !== v._id;
                                return (
                                  <option key={n} value={n} disabled={taken} className={taken ? "text-slate-300" : ""}>
                                    {n}
                                  </option>
                                );
                              })}
                            </select>
                          ) : (
                            <span className="text-muted">–</span>
                          )}
                        </td>
                        <td className="py-2 pr-4">
                          <input
                            type="date"
                            value={v.d.purchaseDate}
                            onChange={(e) => update(v._id, (d) => ({ ...d, purchaseDate: e.target.value }))}
                            disabled={!v.d.redPlates.length}
                            title={v.d.redPlates.length ? "" : "Nur für Fahrzeuge mit rotem Kennzeichen"}
                            className="field h-8 px-1.5 disabled:bg-canvas disabled:text-muted"
                            aria-label="Ankaufdatum"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length ? <p className="px-4 py-10 text-center text-[13px] text-muted">Keine Fahrzeuge gefunden.</p> : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-line bg-canvas/50 px-5 py-3">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Abbrechen
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null} Speichern
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
