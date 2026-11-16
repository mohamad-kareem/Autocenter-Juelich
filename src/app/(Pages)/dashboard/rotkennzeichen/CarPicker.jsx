"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cx } from "@/app/(components)/sales/ui";
import { normVinRP } from "@/lib/redPlates";

/** where the floating list goes: under the input, or above it when there is no room */
function positionFor(el) {
  const r = el?.getBoundingClientRect();
  if (!r) return null;
  const width = Math.max(r.width, 360);
  const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
  const below = window.innerHeight - r.bottom;
  const up = below < 300 && r.top > below;
  return { left, width, top: up ? null : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : null };
}

/**
 * Vehicle input with a floating list (rendered into <body>, so the table's
 * scroll box never cuts it off). Lists only the cars assigned to the active
 * plate; opening shows all of them, typing filters.
 */
export default function CarPicker({ value, vin, vehicles, activePlate, onType, onPick }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const list = useRef(null);
  const input = useRef(null);

  const place = () => setPos(positionFor(wrap.current));

  // follow the input while the page or the table scrolls
  useEffect(() => {
    if (!open) return;
    const follow = () => setPos(positionFor(wrap.current));
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrap.current?.contains(e.target) || list.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const term = query.trim().toLowerCase();
  const hit = (c) => !term || c.name.toLowerCase().includes(term) || c.vin.toLowerCase().includes(term);
  const cars = vehicles
    .filter((c) => c.redPlates.some((r) => r.plateId === activePlate))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const flat = cars.filter(hit);
  const selectedVin = normVinRP(vin || "");

  function show() {
    setQuery("");
    setCursor(0);
    place();
    setOpen(true);
  }

  function choose(c) {
    onPick(c);
    setOpen(false);
  }

  function onKey(e) {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      const n = flat.length;
      if (n) setCursor((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
      return;
    }
    if (e.key === "Enter" && open && flat[cursor]) {
      e.preventDefault();
      choose(flat[cursor]);
    }
  }

  // keep the highlighted row in view
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector(`[data-idx="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor, open]);

  return (
    <div ref={wrap} className="relative">
      <input
        ref={input}
        value={value}
        onChange={(e) => {
          onType(e.target.value);
          setQuery(e.target.value);
          setCursor(0);
          if (!open) place();
          setOpen(true);
        }}
        onFocus={show}
        onKeyDown={onKey}
        placeholder="Fahrzeug wählen oder eingeben"
        className="field h-8 pr-7"
        autoComplete="off"
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? setOpen(false) : (show(), input.current?.focus()))}
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
        aria-label="Fahrzeuge anzeigen"
      >
        <ChevronDown className={cx("h-3.5 w-3.5 transition", open && "rotate-180")} />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={list}
              style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top ?? undefined, bottom: pos.bottom ?? undefined }}
              className="animate-pop-in z-[80] overflow-hidden rounded-xl border border-line bg-white text-left shadow-[0_12px_32px_-8px_rgba(15,23,42,0.25),0_2px_6px_rgba(15,23,42,0.06)]"
            >
              <div className="flex items-center gap-2 border-b border-line bg-[#f8f9fb] px-3 py-2 text-[11.5px] text-muted">
                <Search className="h-3.5 w-3.5" />
                {term ? (
                  <span>
                    {flat.length} von {cars.length} für „<span className="font-medium text-ink">{query.trim()}</span>“
                  </span>
                ) : (
                  <span>Tippen zum Filtern · ↑ ↓ und Enter</span>
                )}
              </div>

              <div className="scroll-slim max-h-[300px] overflow-y-auto py-1">
                {flat.length ? (
                  flat.map((c, i) => {
                    const isSel = selectedVin && normVinRP(c.vin) === selectedVin;
                    const nr = c.redPlates.find((r) => r.plateId === activePlate)?.nr;
                    return (
                      <button
                        key={c._id}
                        type="button"
                        data-idx={i}
                        onMouseEnter={() => setCursor(i)}
                        onClick={() => choose(c)}
                        className={cx("flex w-full items-center gap-3 px-3 py-2 text-left transition", i === cursor ? "bg-slate-100" : "bg-white")}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium text-ink">{c.name || "Unbekanntes Fahrzeug"}</span>
                            {c.sold ? <span className="shrink-0 rounded bg-rose-50 px-1 py-px text-[9.5px] font-bold uppercase tracking-wide text-rose-700">Verkauft</span> : null}
                          </span>
                          <span className="mt-0.5 block truncate font-mono text-[10.5px] text-muted">{c.vin || "ohne FIN"}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-muted">Nr. {nr ?? "–"}</span>
                        <Check className={cx("h-4 w-4 shrink-0 text-emerald-600", !isSel && "invisible")} />
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-6 text-center text-[12.5px] text-muted">
                    {cars.length ? "Kein Fahrzeug gefunden." : "Diesem Kennzeichen sind noch keine Fahrzeuge zugeordnet."}
                    <span className="mt-0.5 block text-[11.5px]">
                      {cars.length ? "Der Text wird so übernommen, wie er eingegeben ist." : "Unter „Fahrzeuge wählen“ zuordnen."}
                    </span>
                  </p>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
