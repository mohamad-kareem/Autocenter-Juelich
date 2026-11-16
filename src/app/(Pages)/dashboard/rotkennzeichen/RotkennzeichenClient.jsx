"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  BookOpen,
  Car,
  Check,
  ChevronDown,
  FileDown,
  Highlighter,
  Loader2,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import PlateBadge from "./PlateBadge";
import RotbuchPanel from "./RotbuchPanel";
import MonthRange from "./MonthRange";
import AssignDialog from "./AssignDialog";
import CarPicker from "./CarPicker";
import { exportFahrtenbuch } from "./exportWord";
import { Modal, api, cx } from "@/app/(components)/sales/ui";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import { MONTHS_SHORT, RP_MESSAGES, formatRange, makerShort, normVinRP, overlaps, toLocalInput } from "@/lib/redPlates";

let tmpCounter = 0;
const localDay = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/**
 * Month range without a year picker: the range ends in the current year.
 * If "von" is after "bis" (e.g. Okt bis Feb), it starts in the previous year.
 */
function periodOf(fromMonth, toMonth) {
  const toYear = new Date().getFullYear();
  const fromYear = fromMonth > toMonth ? toYear - 1 : toYear;
  return { fromYear, toYear, start: new Date(fromYear, fromMonth, 1), end: new Date(toYear, toMonth + 1, 1) };
}

export default function RotkennzeichenClient() {
  const now = new Date();
  const [plates, setPlates] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [activePlate, setActivePlate] = useState("");
  const [fromMonth, setFromMonth] = useState(now.getMonth());
  const [toMonth, setToMonth] = useState(now.getMonth());
  const [sortMode, setSortMode] = useState("date");
  const [trips, setTrips] = useState([]);
  const [newRows, setNewRows] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [editingId, setEditingId] = useState("");
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [noteFor, setNoteFor] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [plateHint, setPlateHint] = useState("");
  const toastTimer = useRef(null);

  const toast = useCallback((text, tone = "ok") => {
    clearTimeout(toastTimer.current);
    setToastMsg({ text, tone });
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
  }, []);

  /* ------------------------------ data ------------------------------ */

  const loadBase = useCallback(async () => {
    const res = await api("/api/rotkennzeichen");
    if (!res.ok) return toast(res.data.error || "Daten konnten nicht geladen werden.", "error");
    setPlates(res.data.plates || []);
    setVehicles(res.data.vehicles || []);
    setActivePlate((cur) => (cur && res.data.plates.some((p) => p._id === cur) ? cur : res.data.plates[0]?._id || ""));
  }, [toast]);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    const { start, end } = periodOf(fromMonth, toMonth);
    const from = start.toISOString();
    const to = end.toISOString();
    const res = await api(`/api/rotkennzeichen/fahrten?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    setLoading(false);
    if (!res.ok) return toast(res.data.error || "Fahrten konnten nicht geladen werden.", "error");
    setTrips(res.data.trips || []);
  }, [fromMonth, toMonth, toast]);

  useEffect(() => {
    const t = setTimeout(loadBase, 0);
    return () => clearTimeout(t);
  }, [loadBase]);

  useEffect(() => {
    const t = setTimeout(loadTrips, 0);
    return () => clearTimeout(t);
  }, [loadTrips]);

  /* ---------------------------- derived ---------------------------- */

  const plateById = useMemo(() => new Map(plates.map((p) => [p._id, p.number])), [plates]);
  const redCars = useMemo(() => vehicles.filter((v) => v.redPlateUse).sort((a, b) => a.name.localeCompare(b.name, "de")), [vehicles]);
  const carByVin = useMemo(() => new Map(vehicles.filter((v) => v.vin).map((v) => [normVinRP(v.vin), v])), [vehicles]);

  const carOf = useCallback((t) => (t.vin ? carByVin.get(normVinRP(t.vin)) : null) || redCars.find((c) => c.name === t.maker) || null, [carByVin, redCars]);

  /** warnings for a saved trip (needs all loaded trips for driver overlaps) */
  const warningsOf = useCallback(
    (t) => {
      const w = {};
      for (const o of trips) {
        if (o._id === t._id || !overlaps(t, o)) continue;
        if (o.plateId === t.plateId) w.overlap = true;
        if (t.driver && o.driver && t.driver.trim().toLowerCase() === o.driver.trim().toLowerCase()) w.overlap = true;
      }
      const car = carOf(t);
      if (car?.purchaseDate && localDay(t.start) < car.purchaseDate) w.beforePurchase = true;
      if (car && car.redPlates.length && !car.redPlates.some((r) => r.plateId === t.plateId)) {
        w.wrongPlate = {
          car: car.name || car.vin,
          plates: car.redPlates.map((r) => plateById.get(r.plateId)).filter(Boolean).join(", "),
          here: plateById.get(t.plateId) || "",
        };
      }
      return w;
    },
    [trips, carOf, plateById],
  );

  const rows = useMemo(() => {
    const list = trips.filter((t) => t.plateId === activePlate);
    list.sort((a, b) => {
      if (sortMode === "nr") {
        const an = a.rotbuchNr ?? Infinity;
        const bn = b.rotbuchNr ?? Infinity;
        if (an !== bn) return an - bn;
      }
      return new Date(a.start) - new Date(b.start);
    });
    return [...list, ...newRows.filter((r) => r.plateId === activePlate)];
  }, [trips, newRows, activePlate, sortMode]);

  const savedRows = rows.filter((r) => !r.isNew);
  const selectedRows = rows.filter((r) => selected.has(r._id));

  /* ---------------------------- actions ---------------------------- */

  function switchPlate(id) {
    setActivePlate(id);
    setSelected(new Set());
    setEditingId("");
    setDraft(null);
  }

  function toggleSelect(id) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function startEdit(row) {
    setEditingId(row._id);
    setDraft({
      start: toLocalInput(row.start),
      end: toLocalInput(row.end),
      type: row.type || "PKW",
      maker: row.maker || "",
      vin: row.vin || "",
      route: row.route || "",
      driver: row.driver || "",
    });
  }

  function addRow() {
    const nowD = new Date();
    const period = periodOf(fromMonth, toMonth);
    const inPeriod = nowD >= period.start && nowD < period.end;
    let start;
    if (inPeriod) start = nowD;
    else {
      const latest = savedRows.filter((r) => r.end).sort((a, b) => new Date(b.end) - new Date(a.end))[0];
      start = latest ? new Date(latest.end) : new Date(period.toYear, toMonth, 1, 8, 0);
    }
    const row = { _id: `new-${++tmpCounter}`, isNew: true, plateId: activePlate, start: start.toISOString(), end: "", type: "PKW", maker: "", vin: "", route: "", driver: "", rotbuchNr: null };
    setNewRows((r) => [...r, row]);
    setSelected(new Set([row._id]));
    startEdit(row);
  }

  function cancelEdit() {
    const row = rows.find((r) => r._id === editingId);
    if (row?.isNew) setNewRows((r) => r.filter((x) => x._id !== row._id));
    setEditingId("");
    setDraft(null);
  }

  async function saveEdit() {
    const row = rows.find((r) => r._id === editingId);
    if (!row || !draft) return;
    const start = draft.start ? new Date(draft.start) : null;
    const end = draft.end ? new Date(draft.end) : null;
    if (!start || !end) return toast(RP_MESSAGES.needTimes, "error");
    if (end <= start) return toast(RP_MESSAGES.endAfterStart, "error");
    const probe = { _id: row._id, plateId: activePlate, start, end };
    if (trips.some((o) => o._id !== row._id && o.plateId === activePlate && overlaps(probe, o))) return toast(RP_MESSAGES.overlap, "error");
    const car = carOf({ vin: draft.vin, maker: draft.maker });
    if (car?.purchaseDate && localDay(start) < car.purchaseDate) return toast(RP_MESSAGES.beforePurchase, "error");

    setBusy("save");
    const body = { ...draft, plateId: activePlate, start: start.toISOString(), end: end.toISOString() };
    const res = row.isNew
      ? await api("/api/rotkennzeichen/fahrten", { method: "POST", body })
      : await api(`/api/rotkennzeichen/fahrten/${row._id}`, { method: "PATCH", body });
    setBusy("");
    if (!res.ok) return toast(res.data.error || "Speichern fehlgeschlagen", "error");
    const saved = res.data.trip;
    if (row.isNew) {
      setNewRows((r) => r.filter((x) => x._id !== row._id));
      setTrips((t) => [...t, saved]);
      setSelected((s) => {
        const n = new Set(s);
        n.delete(row._id);
        return n;
      });
    } else {
      setTrips((t) => t.map((x) => (x._id === saved._id ? saved : x)));
    }
    setEditingId("");
    setDraft(null);
    toast("Gespeichert");
  }

  async function toggleMark(row) {
    if (row.isNew) return toast("Bitte zuerst speichern, dann markieren.", "error");
    const res = await api(`/api/rotkennzeichen/fahrten/${row._id}`, { method: "PATCH", body: { marked: !row.marked } });
    if (!res.ok) return toast(res.data.error || "Speichern fehlgeschlagen", "error");
    setTrips((t) => t.map((x) => (x._id === row._id ? res.data.trip : x)));
  }

  async function deleteRows(list) {
    const ok = await confirmDialog(list.length === 1 ? "Diesen Eintrag wirklich löschen?" : `${list.length} Einträge wirklich löschen?`);
    if (!ok) return;
    const saved = list.filter((r) => !r.isNew).map((r) => r._id);
    const unsaved = new Set(list.filter((r) => r.isNew).map((r) => r._id));
    if (saved.length) {
      const res =
        saved.length === 1
          ? await api(`/api/rotkennzeichen/fahrten/${saved[0]}`, { method: "DELETE" })
          : await api("/api/rotkennzeichen/fahrten/loeschen", { method: "POST", body: { ids: saved } });
      if (!res.ok) return toast(res.data.error || "Löschen fehlgeschlagen", "error");
    }
    setTrips((t) => t.filter((x) => !saved.includes(x._id)));
    setNewRows((r) => r.filter((x) => !unsaved.has(x._id)));
    setSelected(new Set());
    if (list.some((r) => r._id === editingId)) {
      setEditingId("");
      setDraft(null);
    }
    toast(list.length === 1 ? "Eintrag gelöscht" : `${list.length} Einträge gelöscht`);
  }

  async function exportWord() {
    if (!savedRows.length) return toast("Keine Einträge zum Exportieren.", "error");
    setBusy("word");
    try {
      const period = periodOf(fromMonth, toMonth);
      await exportFahrtenbuch({
        plate: plateById.get(activePlate) || "",
        rows: savedRows,
        fromMonth,
        toMonth,
        fromYear: period.fromYear,
        toYear: period.toYear,
      });
      toast("Word-Datei wurde erstellt.");
    } catch {
      toast("Export nach Word fehlgeschlagen.", "error");
    } finally {
      setBusy("");
    }
  }

  const allSelected = savedRows.length > 0 && savedRows.every((r) => selected.has(r._id));

  /* ----------------------------- render ----------------------------- */

  return (
    <div className="mx-auto max-w-[1600px] space-y-3">
      {/* Header */}
      <div className="ind-plate flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {plates.length ? (
            plates.map((p) => (
              <button key={p._id} type="button" onClick={() => switchPlate(p._id)} className="rounded-md transition hover:opacity-100" title={p.number}>
                <PlateBadge number={p.number} size={p._id === activePlate ? "md" : "sm"} active={p._id === activePlate} muted={p._id !== activePlate} />
              </button>
            ))
          ) : (
            <span className="text-[12.5px] text-muted">Noch keine roten Kennzeichen – unter „Fahrzeuge wählen“ anlegen.</span>
          )}
        </div>

        {/* period + sort – one compact steel strip */}
        <div className="flex items-center gap-2">
          <MonthRange
            from={fromMonth}
            to={toMonth}
            onChange={(f, t) => {
              setFromMonth(f);
              setToMonth(t);
            }}
          />
          <button
            type="button"
            onClick={() => setSortMode((m) => (m === "date" ? "nr" : "date"))}
            className="btn btn-secondary btn-sm"
            title="Sortierung wechseln"
          >
            <ArrowDownUp /> {sortMode === "date" ? "Datum" : "Rotbuch-Nr."}
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {selectedRows.length ? (
            <button type="button" onClick={() => deleteRows(selectedRows)} className="btn btn-secondary btn-sm text-rose-700">
              <Trash2 /> Löschen ({selectedRows.length})
            </button>
          ) : null}
          <button type="button" onClick={() => setPanelOpen((o) => !o)} className={cx("btn btn-sm", panelOpen ? "btn-primary" : "btn-secondary")}>
            <BookOpen /> Rotbuch
          </button>
          <button type="button" onClick={() => setAssignOpen(true)} className="btn btn-secondary btn-sm">
            <Car /> Fahrzeuge wählen
          </button>
          <button type="button" onClick={exportWord} disabled={busy === "word"} className="btn btn-secondary btn-sm">
            {busy === "word" ? <Loader2 className="animate-spin" /> : <FileDown />} Word
          </button>
        </div>
      </div>

      <div className={cx("grid items-start gap-3", panelOpen && "lg:grid-cols-[minmax(0,1fr)_380px]")}>
        {/* Trips */}
        <div className="min-w-0 space-y-2.5">
          <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-center text-[13px] [&_td]:border-r [&_td]:border-line [&_td]:px-3 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-line [&_th]:px-3 [&_th:last-child]:border-r-0">
              <thead>
                <tr className="bg-[#f5f6f8] text-center text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  <th className="w-9 border-b border-line py-2 pl-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(savedRows.map((r) => r._id)))}
                      className="h-4 w-4 accent-slate-700"
                      aria-label="Alle auswählen"
                    />
                  </th>
                  <th className="w-12 border-b border-line py-2 pr-2">Nr.</th>
                  <th className="w-[220px] border-b border-line py-2 pr-3">Datum/Uhrzeit</th>
                  <th className="w-[200px] border-b border-line py-2 pr-3">Herst.</th>
                  <th className="w-[180px] border-b border-line py-2 pr-3">FZ-Nr</th>
                  <th className="w-[17%] border-b border-line py-2 pr-3">Fahrstrecke</th>
                  <th className="w-[17%] border-b border-line py-2 pr-3">Fahrer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const editing = r._id === editingId;
                  const w = r.isNew ? {} : warningsOf(r);
                  const red = w.overlap || w.beforePurchase || w.wrongPlate;
                  const isSel = selected.has(r._id);
                  return (
                    <tr
                      key={r._id}
                      className={cx(
                        "align-middle transition",
                        red ? "bg-rose-50" : r.marked ? "bg-amber-50" : isSel ? "bg-slate-100" : "bg-white hover:bg-[#f8f9fb]",
                        r.isNew && !editing && "italic text-muted",
                      )}
                    >
                      <td className="py-2.5 pl-3">
                        <input type="checkbox" checked={isSel} onChange={() => toggleSelect(r._id)} className="h-4 w-4 accent-slate-700" aria-label="Zeile auswählen" />
                      </td>
                      <td className="py-2.5 pr-2 tabular-nums">{r.rotbuchNr ?? "-"}</td>

                      {editing ? (
                        <EditCells
                          draft={draft}
                          setDraft={setDraft}
                          vehicles={vehicles}
                          redCars={redCars}
                          activePlate={activePlate}
                          plateById={plateById}
                          onSave={saveEdit}
                          onCancel={cancelEdit}
                          saving={busy === "save"}
                        />
                      ) : (
                        <>
                          <td className="py-2.5 pr-3 tabular-nums">
                            {r.isNew && !r.end ? <span>{formatRange(r.start, null)} (nicht gespeichert)</span> : formatRange(r.start, r.end)}
                            {w.overlap ? <p className="mt-0.5 text-[11px] font-semibold not-italic text-rose-700">⚠ Zeit- oder Fahrerüberschneidung</p> : null}
                            {w.beforePurchase ? <p className="mt-0.5 text-[11px] font-semibold text-rose-700">⚠ Vor Ankaufdatum benutzt</p> : null}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="font-medium text-ink">{makerShort(r.maker) || "-"}</span>
                              {w.wrongPlate ? (
                                <button
                                  type="button"
                                  title={`Falsches Kennzeichen: ${w.wrongPlate.plates}`}
                                  onClick={() =>
                                    setPlateHint(`${w.wrongPlate.car} ist für ${w.wrongPlate.plates} eingetragen. Dieser Eintrag befindet sich unter ${w.wrongPlate.here}.`)
                                  }
                                  className="text-rose-600"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11.5px]">{r.vin || "-"}</td>
                          <td className="py-2.5 pr-3">{r.route || "-"}</td>
                          <td className={cx("relative py-2.5", isSel && "pr-[104px]!")}>
                            <div className="flex items-center justify-center gap-2">
                              <span className="min-w-0 truncate">{r.driver || "-"}</span>
                              {r.marked ? (
                                <button type="button" onClick={() => setNoteFor(r)} className="ind-act ind-act-solo relative" title="Markierungsnotiz">
                                  <StickyNote className="h-3.5 w-3.5" />
                                  {r.note ? <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" /> : null}
                                </button>
                              ) : null}
                            </div>
                            {isSel ? (
                              <span className="ind-actions absolute right-2.5 top-1/2 -translate-y-1/2">
                                <IconBtn title={r.marked ? "Markierung entfernen" : "Eintrag markieren"} onClick={() => toggleMark(r)} active={r.marked}>
                                  <Highlighter className="h-3.5 w-3.5" />
                                </IconBtn>
                                <IconBtn title="Bearbeiten" onClick={() => startEdit(r)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </IconBtn>
                                <IconBtn title="Löschen" onClick={() => deleteRows([r])} danger>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </IconBtn>
                              </span>
                            ) : null}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!rows.length ? (
            <p className="px-4 py-10 text-center text-[13px] text-muted">
              {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Keine Einträge für diesen Monat."}
            </p>
          ) : null}
          </div>

          <button type="button" onClick={addRow} disabled={!activePlate} className="btn btn-secondary btn-sm">
            <Plus /> Neue Zeile
          </button>
        </div>

        {panelOpen ? <RotbuchPanel vehicles={vehicles} plates={plates} onClose={() => setPanelOpen(false)} /> : null}
      </div>

      {assignOpen ? (
        <AssignDialog
          plates={plates}
          vehicles={vehicles}
          toast={toast}
          onClose={() => setAssignOpen(false)}
          onPlatesChanged={loadBase}
          onSaved={async () => {
            setAssignOpen(false);
            await loadBase();
          }}
        />
      ) : null}

      {noteFor ? (
        <NoteModal
          trip={noteFor}
          onClose={() => setNoteFor(null)}
          onSaved={(t) => {
            setTrips((list) => list.map((x) => (x._id === t._id ? t : x)));
            setNoteFor(null);
            toast("Notiz gespeichert");
          }}
          toast={toast}
        />
      ) : null}

      <Modal open={Boolean(plateHint)} onClose={() => setPlateHint("")} title="Falsches Kennzeichen">
        <p className="flex gap-2 text-[13px] text-body">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          {plateHint}
        </p>
      </Modal>

      {toastMsg ? (
        <div
          className={cx(
            "animate-pop-in fixed bottom-5 left-1/2 z-[90] -translate-x-1/2 rounded-lg px-4 py-2.5 text-[13px] font-medium text-white shadow-float",
            toastMsg.tone === "error" ? "bg-rose-600" : "bg-navy-900",
          )}
          role="status"
        >
          {toastMsg.text}
        </div>
      ) : null}
    </div>
  );
}

function IconBtn({ title, onClick, children, danger, active }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cx("ind-act", danger && "ind-act-danger", active && "ind-act-on")}
    >
      {children}
    </button>
  );
}

/** Cells of the row that is being edited */
function EditCells({ draft, setDraft, vehicles, redCars, activePlate, plateById, onSave, onCancel, saving }) {
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const picked = redCars.find((c) => (draft.vin && normVinRP(c.vin) === normVinRP(draft.vin)) || c.name === draft.maker);
  const otherPlateOnly = picked && picked.redPlates.length && !picked.redPlates.some((r) => r.plateId === activePlate);

  return (
    <>
      <td className="py-2 pr-3">
        <div className="space-y-1">
          <input type="datetime-local" value={draft.start} onChange={(e) => set("start", e.target.value)} className="field h-8 px-1.5 text-[12px]" aria-label="Beginn" />
          <input type="datetime-local" value={draft.end} onChange={(e) => set("end", e.target.value)} className="field h-8 px-1.5 text-[12px]" aria-label="Ende" />
        </div>
      </td>
      <td className="py-2 pr-3">
        <CarPicker
          value={draft.maker}
          vin={draft.vin}
          vehicles={vehicles}
          activePlate={activePlate}
          onType={(v) => {
            const exact = vehicles.find((c) => c.name.toLowerCase() === v.trim().toLowerCase());
            setDraft((d) => ({ ...d, maker: v, vin: exact ? exact.vin : d.vin }));
          }}
          onPick={(c) => setDraft((d) => ({ ...d, maker: c.name, vin: c.vin }))}
        />
        {otherPlateOnly ? (
          <p className="mt-1 text-[11px] font-medium text-rose-700">
            {picked.name} ist für {picked.redPlates.map((r) => plateById.get(r.plateId)).filter(Boolean).join(", ")} eingetragen, nicht für {plateById.get(activePlate)}.
          </p>
        ) : null}
      </td>
      <td className="py-2 pr-3">
        <input value={draft.vin} onChange={(e) => set("vin", e.target.value.toUpperCase())} maxLength={17} className="field h-8 font-mono text-[12px]" />
      </td>
      <td className="py-2 pr-3">
        <input value={draft.route} onChange={(e) => set("route", e.target.value)} className="field h-8" placeholder="z. B. Jülich – TÜV Düren" />
      </td>
      <td className="py-2 pr-3">
        <div className="flex items-center gap-1">
          <input
            value={draft.driver}
            onChange={(e) => set("driver", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSave()}
            className="field h-8"
          />
          <button type="button" onClick={onSave} disabled={saving} className="rounded-md bg-emerald-600 p-1.5 text-white hover:bg-emerald-700" title="Speichern">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          </button>
          <button type="button" onClick={onCancel} className="rounded-md border border-line bg-white p-1.5 text-muted hover:text-ink" title="Abbrechen">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </td>
    </>
  );
}

/** "Markierungsnotiz" */
function NoteModal({ trip, onClose, onSaved, toast }) {
  const [text, setText] = useState(trip.note || "");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await api(`/api/rotkennzeichen/fahrten/${trip._id}`, { method: "PATCH", body: { note: text } });
    setBusy(false);
    if (!res.ok) return toast(res.data.error || "Speichern fehlgeschlagen", "error");
    onSaved(res.data.trip);
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Markierungsnotiz"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null} Speichern
          </button>
        </>
      }
    >
      <textarea rows={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className="field" autoFocus />
      <div className="mt-1.5 flex justify-end text-[11.5px] text-muted">
        <span className="tabular-nums">{text.length}/1000</span>
      </div>
    </Modal>
  );
}

