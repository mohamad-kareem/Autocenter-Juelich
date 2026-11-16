// Shared helpers for the red-plate page (Rotbuch + Fahrtenbuch). Client-safe.

export const MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const MONTHS_LONG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const ROTBUCH_MAX = 20;

const pad = (n) => String(n).padStart(2, "0");

/** Date → "YYYY-MM-DDTHH:MM" in the browser's local time (for datetime-local inputs) */
export function toLocalInput(d) {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

export const fmtDate = (d) => {
  const x = new Date(d);
  return `${pad(x.getDate())}.${pad(x.getMonth() + 1)}.${x.getFullYear()}`;
};
export const fmtTime = (d) => {
  const x = new Date(d);
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

/** "03.11.2026 08:00 bis 10:30" (end date added when it is another day) */
export function formatRange(start, end) {
  if (!start) return "–";
  const s = new Date(start);
  if (!end) return `${fmtDate(s)} ${fmtTime(s)} bis …`;
  const e = new Date(end);
  const sameDay = fmtDate(s) === fmtDate(e);
  return `${fmtDate(s)} ${fmtTime(s)} bis ${sameDay ? "" : `${fmtDate(e)} `}${fmtTime(e)}`;
}

export const overlaps = (a, b) => new Date(a.start) < new Date(b.end) && new Date(a.end) > new Date(b.start);

/** "BMW 320d Touring" → "BMW" */
export const makerShort = (name) => String(name || "").trim().split(/\s+/)[0] || "";

export const normVinRP = (v) => String(v ?? "").replace(/\s+/g, "").toUpperCase();

/** month index of a trip in local time */
export const tripMonth = (t) => new Date(t.start).getMonth();
export const tripYear = (t) => new Date(t.start).getFullYear();

export const RP_MESSAGES = {
  needTimes: "Bitte Start- und Endzeit eingeben.",
  endAfterStart: "Die Endzeit muss nach der Startzeit liegen.",
  overlap: "Zeitüberschneidung: Dieses Fahrzeug/Kennzeichen ist in diesem Zeitraum bereits unterwegs.",
  beforePurchase: "Dieses Fahrzeug kann nicht vor dem Ankaufdatum im Rotbuch benutzt werden.",
};
