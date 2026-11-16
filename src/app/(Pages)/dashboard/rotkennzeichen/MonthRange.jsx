"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarRange } from "lucide-react";
import { MONTHS_SHORT } from "@/lib/redPlates";
import { cx } from "@/app/(components)/sales/ui";

const MONTHS_LONG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** months from → to (wraps over the new year, e.g. Nov – Feb) */
const inRange = (m, from, to) => (from <= to ? m >= from && m <= to : m >= from || m <= to);

/**
 * Period picker with two clearly labelled fields "Von" and "Bis".
 * The field being edited is highlighted; a click on a month fills it.
 * After "Von" it jumps to "Bis", after "Bis" the period is applied.
 */
export default function MonthRange({ from, to, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from, to });
  const [field, setField] = useState("from");
  const box = useRef(null);

  useEffect(() => {
    if (!open) return;
    const down = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  function toggle() {
    if (open) return setOpen(false);
    setDraft({ from, to });
    setField("from");
    setOpen(true);
  }

  function pick(m) {
    if (field === "from") {
      setDraft((d) => ({ from: m, to: d.to }));
      setField("to");
      return;
    }
    onChange(draft.from, m);
    setOpen(false);
  }

  const wraps = draft.from > draft.to;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        className={cx("btn btn-secondary btn-sm", open && "ring-2 ring-[#3e454e]/15")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Zeitraum wählen"
      >
        <CalendarRange />
        <span className="font-normal text-[#6b7480]">Von</span> {MONTHS_SHORT[from]} <span className="font-normal text-[#6b7480]">bis</span> {MONTHS_SHORT[to]}
      </button>

      {open ? (
        <div role="dialog" aria-label="Zeitraum" className="absolute left-0 top-[calc(100%+6px)] z-40 w-[260px] overflow-hidden rounded-[5px] border border-[#a9b0b9] bg-white shadow-[0_10px_28px_rgba(20,26,33,0.18)]">
          {/* the two fields */}
          <div className="flex gap-2 border-b border-[#e3e6ea] bg-[#eef0f2] p-2.5">
            <FieldBox label="Von" value={draft.from} active={field === "from"} onClick={() => setField("from")} />
            <FieldBox label="Bis" value={draft.to} active={field === "to"} onClick={() => setField("to")} />
          </div>

          <p className="px-3 pt-2.5 text-[11.5px] text-[#5d6671]">{field === "from" ? "Startmonat auswählen:" : "Endmonat auswählen:"}</p>

          <div className="grid grid-cols-4 gap-1 p-2.5 pt-1.5">
            {MONTHS_SHORT.map((m, i) => {
              const current = i === (field === "from" ? draft.from : draft.to);
              const mid = !current && inRange(i, draft.from, draft.to);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => pick(i)}
                  className={cx(
                    "h-8 rounded-[3px] text-[12.5px] font-medium transition",
                    current ? "bg-gradient-to-b from-[#59616c] to-[#3e454e] font-semibold text-white" : mid ? "bg-[#e6e9ec] text-[#1f252c]" : "text-[#3a414a] hover:bg-[#f1f3f5]",
                  )}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[#eceef1] px-3 py-2 text-[11px] text-muted">
            <span>{wraps ? "über den Jahreswechsel" : ""}</span>
            <button
              type="button"
              className="hover:text-ink"
              onClick={() => {
                const m = new Date().getMonth();
                onChange(m, m);
                setOpen(false);
              }}
            >
              Aktueller Monat
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FieldBox({ label, value, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "flex-1 rounded-[4px] border px-2.5 py-1.5 text-left transition",
        active ? "border-[#3e454e] bg-white shadow-[0_0_0_2px_rgba(62,69,78,0.12)]" : "border-[#cfd4da] bg-[#f6f7f8] hover:bg-white",
      )}
    >
      <span className="block text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#6b7480]">{label}</span>
      <span className="block text-[13px] font-semibold text-[#1f252c]">{MONTHS_LONG[value]}</span>
    </button>
  );
}
