export const runtime = "nodejs";

import { getStaffUser } from "@/lib/messages";
import { loadBrain, relearn, resetBrainSection, saveBrainSection, serializeBrain } from "@/lib/brainServer";

/** GET – the whole brain (everyone in the portal) */
export async function GET() {
  if (!(await getStaffUser())) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  try {
    return Response.json({ brain: serializeBrain(await loadBrain()) });
  } catch {
    return Response.json({ error: "Gehirn konnte nicht geladen werden." }, { status: 500 });
  }
}

/** PUT { section, value } – save one part (admin) */
export async function PUT(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Nur Administratoren können das Gehirn ändern." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  try {
    return Response.json({ brain: await saveBrainSection(String(body?.section || ""), body?.value, user) });
  } catch (err) {
    return Response.json({ error: err?.message || "Speichern fehlgeschlagen." }, { status: 400 });
  }
}

/** POST { action: "learn" } – learn from own data now · { action: "reset", section } – back to standard (admin) */
export async function POST(req) {
  const user = await getStaffUser();
  if (!user) return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    if (body?.action === "learn") return Response.json({ brain: await relearn() });
    if (body?.action === "reset") {
      if (user.role !== "admin") return Response.json({ error: "Nur Administratoren." }, { status: 403 });
      return Response.json({ brain: await resetBrainSection(String(body?.section || ""), user) });
    }
    return Response.json({ error: "Unbekannte Aktion." }, { status: 400 });
  } catch (err) {
    return Response.json({ error: err?.message || "Fehlgeschlagen." }, { status: 500 });
  }
}
