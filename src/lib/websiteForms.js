import "server-only";

const hits = new Map();
const WINDOW = 10 * 60_000;

export function guardWebsiteForm(request, kind, limit = 5) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 403 });
  }
  const now = Date.now();
  for (const [key, entry] of hits) if (entry.until <= now) hits.delete(key);
  const ip = request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for") || "unknown";
  const key = `${kind}:${ip.split(",")[0].trim()}`;
  const entry = hits.get(key) || { count: 0, until: now + WINDOW };
  entry.count += 1;
  hits.set(key, entry);
  if (entry.count > limit) {
    return Response.json({ error: "Zu viele Anfragen. Bitte versuchen Sie es später erneut." }, { status: 429, headers: { "Retry-After": String(Math.ceil((entry.until - now) / 1000)) } });
  }
  return null;
}

export async function readWebsiteBody(request, maxBytes) {
  const reader = request.body?.getReader();
  if (!reader) throw Response.json({ error: "Ungültiges JSON." }, { status: 400 });
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw Response.json({ error: "Anfrage zu groß." }, { status: 413 });
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export async function readWebsiteJson(request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw Response.json({ error: "Bitte JSON senden." }, { status: 415 });
  }
  const body = await readWebsiteBody(request, 64 * 1024);
  try {
    const data = JSON.parse(body.toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw Response.json({ error: "Ungültiges JSON." }, { status: 400 });
  }
}
