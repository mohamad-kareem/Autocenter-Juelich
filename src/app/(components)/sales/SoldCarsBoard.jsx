"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, ListTodo, Loader2, MapPin, Phone, Truck } from "lucide-react";
import { ErrorNote, Modal, TaskCheck, api, cx, toggleTask } from "./ui";
import { dateDE, mapsHref, telHref } from "@/lib/sales";
import { confirmDialog, alertDialog } from "@/app/(components)/ConfirmHost";

const STEEL_BADGE = "bg-gradient-to-b from-white to-[#eef0f2] text-[#3e454e] ring-1 ring-inset ring-[#a3aab3]/35";

/** Dashboard: one compact card per car that is sold but not handed over yet. */
export default function SoldCarsBoard({ cars: initial = [] }) {
  const [cars, setCars] = useState(initial);
  const [tasksFor, setTasksFor] = useState(null); // car
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [savingTask, setSavingTask] = useState("");
  const [busy, setBusy] = useState("");
  const activeTaskLoad = useRef(null);

  if (!cars.length) return null;

  async function openTasks(car) {
    const request = {};
    activeTaskLoad.current = request;
    setTasksFor(car);
    setLoadingTasks(true);
    setTaskError("");
    const res = await api(`/api/tasks?vehicle=${car._id}`);
    if (activeTaskLoad.current !== request) return;
    setLoadingTasks(false);
    setTasks(res.ok ? res.data.tasks || [] : []);
    if (!res.ok) setTaskError(res.data.error || "Aufgaben konnten nicht geladen werden.");
  }

  function closeTasks() {
    activeTaskLoad.current = null;
    setTasksFor(null);
  }

  async function tick(task) {
    if (savingTask) return;
    const request = activeTaskLoad.current;
    setSavingTask(task._id);
    setTaskError("");
    const updated = await toggleTask(task);
    setSavingTask("");
    if (!updated) {
      if (activeTaskLoad.current === request) setTaskError("Die Aufgabe konnte nicht gespeichert werden.");
      return;
    }
    const next = tasks.map((t) => (t._id === task._id ? updated : t));
    if (activeTaskLoad.current === request) setTasks(next);
    const open = next.filter((t) => t.status === "open").length;
    setCars((list) => list.map((c) => (c._id === tasksFor._id ? { ...c, openTasks: open } : c)));
  }

  async function handOver(car) {
    const ok = await confirmDialog(
      car.openTasks
        ? { title: "Noch offene Aufgaben", message: `${car.name}: noch ${car.openTasks} offene Aufgabe(n). Trotzdem übergeben?`, confirmLabel: "Trotzdem übergeben" }
        : { title: "Fahrzeug übergeben", message: `${car.name} an ${car.buyerName || "den Käufer"} übergeben?`, confirmLabel: "Übergeben" },
    );
    if (!ok) return;
    setBusy(`h-${car._id}`);
    const res = await api(`/api/fahrzeugakten/${car._id}`, { method: "PATCH", body: { action: "handover" } });
    setBusy("");
    if (res.ok) setCars((list) => list.filter((c) => c._id !== car._id));
    else alertDialog(res.data.error || "Übergabe fehlgeschlagen.");
  }

  return (
    <section>
      <h2 className="mb-2 text-[13px] font-semibold text-ink">Verkauft – wartet auf Abholung</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {cars.map((car) => {
          const ready = car.openTasks === 0;
          return (
            <article key={car._id} className="card flex h-full flex-col overflow-hidden">
              <div className="flex-1 space-y-2 px-3.5 pb-3 pt-3">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/dashboard/fahrzeugverwaltung?id=${car._id}`} className="min-w-0">
                    <h3 className="truncate text-[13.5px] font-semibold text-ink hover:text-brand-700">{car.name}</h3>
                    <p className="text-[11.5px] text-muted">
                      verkauft {dateDE(car.soldAt)}
                      {car.isPrivateSale ? " · Privat" : null}
                    </p>
                  </Link>
                  <span
                    className={cx(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-semibold ring-1 ring-inset",
                      car.keyNumber ? STEEL_BADGE : "bg-canvas text-muted ring-line",
                    )}
                    title="Schlüsselnummer"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> {car.keyNumber || "–"}
                  </span>
                </div>
                <p className="truncate font-mono text-[11.5px] text-muted">{car.vin || "ohne FIN"}</p>
                <div className="space-y-1 text-[12.5px]">
                  {car.buyerName ? <p className="truncate font-medium text-ink">{car.buyerName}</p> : null}
                  {car.buyerPhone ? (
                    <a href={telHref(car.buyerPhone)} className="flex items-center gap-1.5 text-brand-700 hover:underline">
                      <Phone className="h-3.5 w-3.5" /> {car.buyerPhone}
                    </a>
                  ) : null}
                  {car.buyerAddress ? (
                    <a href={mapsHref([car.buyerAddress])} target="_blank" rel="noreferrer" className="flex items-start gap-1.5 text-body hover:text-brand-700">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" /> <span className="line-clamp-2">{car.buyerAddress}</span>
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="mt-auto flex items-center gap-1.5 border-t border-line bg-canvas/40 px-3 py-2">
                <span
                  className={cx(
                    "mr-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    ready ? "bg-emerald-100 text-emerald-900" : STEEL_BADGE,
                  )}
                >
                  {ready ? <CheckCircle2 className="h-3 w-3" /> : <ListTodo className="h-3 w-3" />}
                  {ready ? "Bereit zur Abholung" : `${car.openTasks} offene`}
                </span>
                <button type="button" onClick={() => openTasks(car)} disabled={Boolean(savingTask)} className="btn btn-secondary btn-sm">
                  Aufgaben
                </button>
                <button type="button" onClick={() => handOver(car)} disabled={busy === `h-${car._id}`} className="btn btn-primary btn-sm">
                  {busy === `h-${car._id}` ? <Loader2 className="animate-spin" /> : <Truck />} Übergeben
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <Modal open={Boolean(tasksFor)} onClose={closeTasks} title={
        <span className="block min-w-0">
          <span className="block leading-tight">Aufgaben zur Übergabe</span>
          {tasksFor ? <span className="mt-0.5 block break-words text-[12px] font-normal leading-snug text-muted">{tasksFor.name}</span> : null}
        </span>
      }>
        {loadingTasks ? (
          <p role="status" className="flex min-h-20 items-center justify-center gap-2 rounded-lg border border-line bg-canvas/50 text-[13px] text-muted">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Aufgaben werden geladen …
          </p>
        ) : tasks.length ? (
          <div className="space-y-3">
            {taskError ? <ErrorNote>{taskError}</ErrorNote> : null}
            <ul className="space-y-2">
              {tasks.map((task) => (
                <li key={task._id}>
                  <TaskCheck task={task} onToggle={tick} busy={savingTask === task._id} disabled={Boolean(savingTask)} variant="card" />
                </li>
              ))}
            </ul>
          </div>
        ) : taskError ? (
          <div className="space-y-3">
            <ErrorNote>{taskError}</ErrorNote>
            <button type="button" onClick={() => openTasks(tasksFor)} className="btn btn-secondary btn-sm">Erneut laden</button>
          </div>
        ) : (
          <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-canvas/40 px-3 py-4 text-center">
            <ListTodo aria-hidden="true" className="h-5 w-5 text-muted" />
            <p className="text-[13px] text-muted">Keine Aufgaben für dieses Fahrzeug.</p>
          </div>
        )}
      </Modal>
    </section>
  );
}
