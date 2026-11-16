"use client";

import { BookOpen, CarFront, X } from "lucide-react";
import PlateBadge from "./PlateBadge";
import { dateDE } from "@/lib/sales";
import { shortTitle } from "@/lib/cars";

/**
 * Right side panel: the Rotbuch (read only) – one block per red plate,
 * cars in Rotbuch order.
 */
export default function RotbuchPanel({ vehicles, plates, onClose }) {
  const cars = vehicles.filter((v) => v.redPlateUse);
  const groups = plates
    .map((p) => ({
      key: p._id,
      plate: p.number,
      rows: cars
        .map((v) => ({ v, nr: v.redPlates.find((r) => r.plateId === p._id)?.nr }))
        .filter((x) => x.nr !== undefined)
        .sort((a, b) => (a.nr ?? 9999) - (b.nr ?? 9999) || a.v.name.localeCompare(b.v.name, "de")),
    }))
    .filter((g) => g.rows.length);
  const known = new Set(plates.map((p) => p._id));
  const loose = cars.filter((v) => !v.redPlates.some((r) => known.has(r.plateId)));
  if (loose.length) groups.push({ key: "none", plate: "", rows: loose.map((v) => ({ v, nr: null })) });

  return (
    <aside className="card flex max-h-[calc(100vh-9rem)] flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
      <div className="ind-toolbar flex items-center gap-2 px-3.5 py-2.5">
        <BookOpen className="h-4 w-4 text-[#5a636e]" />
        <h2 className="text-[13.5px] font-semibold text-ink">Rotbuch</h2>
        <span className="ind-count tabular-nums">{cars.length}</span>
        <button type="button" onClick={onClose} className="ind-icon-btn ml-auto" aria-label="Schließen" title="Schließen">
          <X className="h-4 w-4" />
        </button>
      </div>

      {groups.length ? (
        <div className="scroll-slim flex-1 overflow-y-auto">
          {groups.map((g) => (
            <section key={g.key}>
              <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-[#d5d9de] bg-[#f3f4f6] px-3.5 py-1.5">
                {g.plate ? <PlateBadge number={g.plate} size="xs" /> : <span className="text-[11px] font-semibold text-muted">Ohne Kennzeichen</span>}
                <span className="ml-auto text-[11px] tabular-nums text-muted">
                  {g.rows.length} {g.rows.length === 1 ? "Fahrzeug" : "Fahrzeuge"}
                </span>
              </div>
              <ul className="divide-y divide-[#eceef1]">
                {g.rows.map(({ v }) => (
                  <li key={v._id} className="flex items-center gap-4 px-4 py-3.5">
                    <span className="flex h-[62px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-[#eceef1] text-[#a3aab3] ring-1 ring-[#e1e4e8]">
                      {v.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.image} alt="" className={v.sold ? "h-full w-full object-cover grayscale" : "h-full w-full object-cover"} />
                      ) : (
                        <CarFront className="h-6 w-6" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink" title={v.name || ""}>{shortTitle(v.name, 3) || "Unbekanntes Fahrzeug"}</p>
                      <p className="mt-1 truncate font-mono text-[11.5px] tracking-[0.04em] text-muted">{v.vin || "FIN fehlt"}</p>
                    </div>
                    <div className="shrink-0 space-y-0.5 text-right text-[12px] leading-tight">
                      {v.sold ? (
                        <>
                          <span className="block font-semibold text-[#a12d22]">Verkauft</span>
                          <span className="block text-muted">{v.soldAt ? dateDE(v.soldAt) : ""}</span>
                        </>
                      ) : (
                        <>
                          <span className="block text-muted">Ankauf</span>
                          <span className="block text-body">{v.purchaseDate ? dateDE(v.purchaseDate) : "–"}</span>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-[13px] text-muted">
          <BookOpen className="h-7 w-7 text-line-strong" />
          Keine Fahrzeuge mit Rotkennzeichen
        </div>
      )}
    </aside>
  );
}
