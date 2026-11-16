"use client";

// Fahrzeugakte next to the contract form (screen only).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  FileImage,
  FolderPlus,
  Fuel,
  KeyRound,
  Loader2,
  OctagonAlert,
} from "lucide-react";
import { Pill, TaskCheck, api, cx, toggleTask } from "./ui";
import PlateBadge from "@/app/(Pages)/dashboard/rotkennzeichen/PlateBadge";
import { PHASE_STYLES, berlinDay, daysBetween, formatEuro, monthDE, phaseLabel, tuevStatusLabel } from "@/lib/sales";

const kmFmt = (n) => (n == null ? "–" : `${new Intl.NumberFormat("de-DE").format(n)} km`);

export default function VehicleFilePanel({ vin, adId, vehicleId, contractId, ad, draftVehicle, onLoaded }) {
  const [state, setState] = useState({ loading: true, vehicle: null, tasks: [], warnings: [], redPlates: [] });
  const [copied, setCopied] = useState(false);
  const [busyTask, setBusyTask] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (vin) qs.set("vin", vin);
    if (adId) qs.set("ad", adId);
    if (vehicleId) qs.set("vehicle", vehicleId);
    if (contractId) qs.set("contract", contractId);
    if (![...qs.keys()].some((k) => k !== "contract")) {
      setState({ loading: false, vehicle: null, tasks: [], warnings: [], redPlates: [] });
      onLoaded?.({ vehicle: null, warnings: [] });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    const res = await api(`/api/fahrzeugakten/lookup?${qs}`);
    if (!res.ok) {
      setError(res.data.error || "Fahrzeugakte konnte nicht geladen werden.");
      setState((s) => ({ ...s, loading: false }));
      return;
    }
    setError("");
    setState({ loading: false, vehicle: res.data.vehicle, tasks: res.data.tasks || [], warnings: res.data.warnings || [], redPlates: res.data.redPlates || [] });
    onLoaded?.(res.data);
  }, [vin, adId, vehicleId, contractId, onLoaded]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function tick(task) {
    setBusyTask(task._id);
    const updated = await toggleTask(task);
    if (updated) setState((s) => ({ ...s, tasks: s.tasks.map((t) => (t._id === task._id ? updated : t)) }));
    setBusyTask("");
  }

  async function createFile() {
    setCreating(true);
    const res = await api("/api/fahrzeugakten", { method: "POST", body: { ...draftVehicle, adId: adId || draftVehicle?.adId || "" } });
    setCreating(false);
    if (!res.ok) {
      setError(res.data.error || "Fahrzeugakte konnte nicht angelegt werden.");
      return;
    }
    load();
  }

  function copyVin(value) {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  }

  const v = state.vehicle;
  const daysInStock = v?.inStockSince ? daysBetween(v.inStockSince, berlinDay()) : null;
  const openTasks = state.tasks.filter((t) => t.status === "open").length;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Fahrzeugakte</p>
        <div className="flex items-center gap-1.5">
          {v ? <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", PHASE_STYLES[v.phase])}>{phaseLabel(v.phase)}</span> : null}
        </div>
      </div>

      {/* Warnings that stop mistakes */}
      {state.warnings.length ? (
        <ul className="space-y-1.5 border-b border-line px-4 py-3">
          {state.warnings.map((w) => (
            <li
              key={w.code}
              className={cx(
                "flex items-start gap-2 rounded-md px-2.5 py-2 text-[12.5px] font-medium",
                w.level === "error" ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-900",
              )}
            >
              {w.level === "error" ? <OctagonAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
              <span className="flex-1">
                {w.text}{" "}
                {w.href ? (
                  <Link href={w.href} className="underline underline-offset-2">
                    {w.linkLabel}
                  </Link>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p className="border-b border-line px-4 py-2 text-[12px] text-rose-700">{error}</p> : null}

      {state.loading && !v ? (
        <div className="flex items-center gap-2 px-4 py-6 text-[13px] text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Fahrzeugakte wird geladen …
        </div>
      ) : !v ? (
        <div className="px-4 py-5 text-[13px]">
          <p className="text-muted">
            {vin || adId ? "Zu diesem Fahrzeug gibt es noch keine Akte." : "Sobald FIN oder Fahrzeug eingetragen ist, erscheint hier die Akte."}
          </p>
          {(vin || adId) && draftVehicle?.name ? (
            <button type="button" onClick={createFile} disabled={creating} className="btn btn-secondary btn-sm mt-3">
              {creating ? <Loader2 className="animate-spin" /> : <FolderPlus />}
              Fahrzeugakte anlegen
            </button>
          ) : null}
          {(vin || adId) && !draftVehicle?.name ? <p className="mt-2 text-[12px] text-muted">Wird beim Speichern automatisch angelegt.</p> : null}
        </div>
      ) : (
        <>
          <div className="space-y-2.5 px-4 py-3">
            <p className="text-[14px] font-semibold leading-snug text-ink">{v.name || "Fahrzeug"}</p>
            {v.vin ? (
              <button
                type="button"
                onClick={() => copyVin(v.vin)}
                className="group flex w-full items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5 text-left"
                title="FIN kopieren"
              >
                <span className="font-mono text-[12.5px] tracking-wide text-ink">{v.vin}</span>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-muted group-hover:text-ink" />}
              </button>
            ) : null}

            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
              <Fact label="Preis (Anzeige)" value={ad?.price != null ? formatEuro(ad.price) : v.price != null ? formatEuro(v.price) : "–"} />
              <Fact label="Kilometer" value={kmFmt(ad?.mileage ?? v.mileage)} />
              <Fact
                label="Schlüssel"
                value={
                  <span className="inline-flex items-center gap-1">
                    <KeyRound className="h-3 w-3 text-muted" />
                    {v.keyNumber ? `Nr. ${v.keyNumber}` : "–"} · {v.keyCount} Stk.
                  </span>
                }
              />
              <Fact label="Standtage" value={daysInStock != null ? `${daysInStock} Tage` : "–"} />
              <Fact label="TÜV" value={`${tuevStatusLabel(v.tuevStatus)}${v.tuevUntil ? ` · ${monthDE(v.tuevUntil)}` : ""}`} />
              <Fact
                label="Rotes Kennzeichen"
                value={
                  state.redPlates?.length ? (
                    <span className="flex flex-wrap gap-1.5 pt-0.5">
                      {state.redPlates.map((r) => (
                        <PlateBadge key={r.plateId} number={r.number} size="xs" />
                      ))}
                    </span>
                  ) : (
                    v.redPlate || "–"
                  )
                }
              />
              {v.tankEmpty ? (
                <Fact
                  label="Tank"
                  value={
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <Fuel className="h-3 w-3" /> leer
                    </span>
                  }
                />
              ) : null}
            </dl>

            {adId || v.adId ? (
              <div className="pt-0.5 text-[12px]">
                <Link href={`/fahrzeuge/${adId || v.adId}`} target="_blank" className="link inline-flex items-center gap-1">
                  Anzeige <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ) : null}
          </div>

          {/* Registration document */}
          <div className="border-t border-line px-4 py-3">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Fahrzeugschein</p>
            {v.hasRegistrationPhoto ? (
              <a href={`/api/fahrzeugakten/${v._id}/photo`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md ring-1 ring-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/fahrzeugakten/${v._id}/photo?t=${encodeURIComponent(v.updatedAt || "")}`} alt="Fahrzeugschein" className="h-32 w-full object-cover" />
              </a>
            ) : (
              <Link
                href={`/dashboard/fahrzeugverwaltung?id=${v._id}`}
                className="flex items-center gap-2 rounded-md border border-dashed border-line-strong px-3 py-3 text-[12px] text-muted hover:border-brand-500 hover:text-brand-700"
              >
                <FileImage className="h-4 w-4" /> Kein Foto – in der Akte hochladen
              </Link>
            )}
          </div>

          {/* Tasks */}
          <div className="border-t border-line px-4 py-3">
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Aufgaben</p>
              {state.tasks.length ? (
                <Pill tone={openTasks ? "amber" : "green"}>{openTasks ? `${openTasks} offen` : "Alles erledigt"}</Pill>
              ) : null}
            </div>
            {state.tasks.length ? (
              <div className="-mx-1.5">
                {state.tasks.map((t) => (
                  <TaskCheck key={t._id} task={t} onToggle={tick} busy={busyTask === t._id} />
                ))}
              </div>
            ) : (
              <p className="flex items-center gap-1.5 text-[12px] text-muted">
                <CalendarClock className="h-3.5 w-3.5" /> Keine Aufgaben. Besondere Vereinbarungen werden beim Speichern zu Aufgaben.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className="truncate font-medium text-ink">{value}</dd>
    </div>
  );
}
