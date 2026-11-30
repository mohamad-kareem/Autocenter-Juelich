import "server-only";

export async function sendToCarvio(endpoint, payload) {
  const base = process.env.CARVIO_URL?.trim().replace(/\/+$/, "");
  const key = process.env.CARVIO_API_KEY?.trim();
  if (!base || !key || !base.startsWith("https://") || base.includes("YOUR-CARVIO-ADDRESS")) {
    return Response.json({ error: "Das Formular ist gerade nicht verfügbar." }, { status: 503 });
  }
  try {
    const response = await fetch(`${base}/api/website/${endpoint}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(endpoint === "ankauf" ? 60_000 : 20_000),
    });
    const data = await response.json();
    const headers = { "Cache-Control": "no-store" };
    if (response.status === 201 && data.ok === true && /^[a-f0-9]{24}$/i.test(data.id)) {
      return Response.json({ ok: true, id: data.id }, { status: 201, headers });
    }
    return Response.json(
      { error: typeof data.error === "string" ? data.error : "Senden fehlgeschlagen. Bitte versuchen Sie es erneut.", ...(typeof data.field === "string" ? { field: data.field } : {}) },
      { status: response.ok ? 502 : response.status, headers },
    );
  } catch {
    return Response.json({ error: "Carvio ist gerade nicht erreichbar. Bitte versuchen Sie es erneut." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
