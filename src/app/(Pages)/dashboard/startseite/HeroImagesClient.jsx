"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { confirmDialog } from "@/app/(components)/ConfirmHost";

const cx = (...c) => c.filter(Boolean).join(" ");

function formatBytes(n) {
  if (!n) return "–";
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function HeroImagesClient() {
  return (
    <div className="space-y-4">
      <ImageSection
        slot="hero"
        title="Hintergrundbilder"
        hint="Großer Bereich oben · wechseln alle 8 Sekunden"
        ordered
        action={
          <Link href="/" target="_blank" className="btn btn-secondary btn-sm">
            <ExternalLink className="h-3.5 w-3.5" />
            Startseite ansehen
          </Link>
        }
      />

      <ImageSection slot="about" title="Foto „Autokauf mit gutem Gefühl“" hint="Ein Bild, möglichst Querformat (4:3)" />
    </div>
  );
}

function ImageSection({ slot, title, hint, ordered = false, action = null }) {
  const [images, setImages] = useState([]);
  const [max, setMax] = useState(ordered ? 6 : 1);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/hero-images?slot=${slot}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Bilder konnten nicht geladen werden.");
        return;
      }
      setError("");
      setImages(data.images || []);
      setMax(data.max || 1);
    } catch {
      setError("Keine Verbindung zum Server.");
    } finally {
      setLoading(false);
    }
  }, [slot]);

  useEffect(() => {
    load();
  }, [load]);

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    setUploading(true);
    setError("");
    let added = 0;
    for (const file of files) {
      if (images.length + added >= max) {
        setError(
          max === 1
            ? "Es ist bereits ein Bild hinterlegt. Bitte zuerst das vorhandene löschen."
            : `Maximal ${max} Bilder. Bitte zuerst ein Bild löschen.`,
        );
        break;
      }
      const body = new FormData();
      body.append("file", file);
      body.append("slot", slot);
      try {
        const res = await fetch("/api/hero-images", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Upload fehlgeschlagen.");
          break;
        }
        added += 1;
      } catch {
        setError("Keine Verbindung zum Server.");
        break;
      }
    }
    setUploading(false);
    load();
  }

  async function patch(id, payload, { reload = true } = {}) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/hero-images/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Änderung fehlgeschlagen.");
        return false;
      }
      if (reload)
        setImages((list) =>
          list.map((img) => (img._id === id ? data.image : img)),
        );
      return true;
    } catch {
      setError("Keine Verbindung zum Server.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id) {
    if (!(await confirmDialog("Dieses Bild wirklich löschen?"))) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/hero-images/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Löschen fehlgeschlagen.");
        return;
      }
      setImages((list) => list.filter((img) => img._id !== id));
    } catch {
      setError("Keine Verbindung zum Server.");
    } finally {
      setBusyId(null);
    }
  }

  /** Put the picture at the chosen place and renumber the rest. */
  async function moveTo(id, targetIndex) {
    const from = images.findIndex((i) => i._id === id);
    if (from < 0 || from === targetIndex) return;

    const list = [...images];
    const [moved] = list.splice(from, 1);
    list.splice(targetIndex, 0, moved);
    setImages(list);

    setBusyId(id);
    await Promise.all(
      list.map((img, index) =>
        img.sort === index
          ? null
          : patch(img._id, { sort: index }, { reload: false }),
      ),
    );
    setBusyId(null);
    load();
  }

  const full = images.length >= max;

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        if (!full) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (!full) uploadFiles(e.dataTransfer.files);
      }}
      className={cx("card overflow-hidden transition", dragOver && "ring-2 ring-inset ring-[#59616c]")}
    >
      {/* Header: title, count, upload */}
      <div className="ind-toolbar flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <div className="mr-auto min-w-0">
          <h2 className="text-[13.5px] font-semibold text-ink">
            {title} <span className="ind-count ml-1 align-middle">{images.length}/{max}</span>
          </h2>
          <p className="text-[11.5px] text-muted">
            {hint} · Bilder hierher ziehen · JPG, PNG, WebP, AVIF bis 12 MB
          </p>
        </div>
        {action}
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading || full} className="btn btn-primary btn-sm">
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
          {uploading ? "Lädt …" : "Bild hinzufügen"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={max > 1}
          className="hidden"
          onChange={(e) => {
            uploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {error ? (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {/* Thumbnails */}
      <div className="p-4">
        {loading ? (
          <p className="flex items-center gap-2 text-[12.5px] text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Bilder werden geladen …
          </p>
        ) : !images.length ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-line-strong px-4 py-5 text-[12.5px] text-muted hover:text-ink"
          >
            <UploadCloud className="h-4 w-4" />
            Noch kein eigenes Bild – es wird das mitgelieferte Foto angezeigt.
          </button>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {images.map((img, i) => (
              <li key={img._id} className="overflow-hidden rounded-md border border-line bg-white">
                <div
                  className="relative aspect-[16/10] bg-canvas"
                  title={`${img.fileName || "Bild"} · ${formatBytes(img.bytes)}${img.width ? ` · ${img.width}×${img.height}` : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.alt} className={cx("h-full w-full object-cover", !img.active && "opacity-45 grayscale")} />
                  {ordered ? (
                    <span className="absolute left-1.5 top-1.5 rounded-[3px] bg-[#2b3138]/80 px-1.5 text-[10.5px] font-semibold leading-[18px] text-white">
                      {i + 1}
                    </span>
                  ) : null}
                  {!img.active ? (
                    <span className="absolute right-1.5 top-1.5 rounded-[3px] bg-[#2b3138]/80 px-1.5 text-[10px] font-semibold leading-[18px] text-white">
                      Ausgeblendet
                    </span>
                  ) : null}
                </div>

                <div className="space-y-1.5 p-2">
                  <input
                    aria-label="Bildbeschreibung (Alt-Text)"
                    defaultValue={img.alt}
                    onBlur={(e) => {
                      const value = e.target.value.trim();
                      if (value !== img.alt) patch(img._id, { alt: value });
                    }}
                    className="field h-7 px-2 text-[12px]"
                    placeholder="Bildbeschreibung"
                  />
                  <div className="flex items-center gap-1.5">
                    {ordered && images.length > 1 ? (
                      <select
                        aria-label="Reihenfolge"
                        value={i}
                        onChange={(e) => moveTo(img._id, Number(e.target.value))}
                        disabled={busyId === img._id}
                        className="field h-7 min-w-0 flex-1 px-1.5 text-[12px]"
                      >
                        {images.map((_, index) => (
                          <option key={index} value={index}>
                            Platz {index + 1}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="flex-1" />
                    )}
                    <span className="ind-actions shrink-0">
                      <button
                        type="button"
                        onClick={() => patch(img._id, { active: !img.active })}
                        disabled={busyId === img._id}
                        className="ind-act"
                        title={img.active ? "Ausblenden" : "Einblenden"}
                        aria-label={img.active ? "Ausblenden" : "Einblenden"}
                      >
                        {img.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(img._id)}
                        disabled={busyId === img._id}
                        className="ind-act ind-act-danger"
                        title="Löschen"
                        aria-label="Löschen"
                      >
                        {busyId === img._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
