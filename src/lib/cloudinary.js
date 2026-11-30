import "server-only";
import { createHash, randomUUID } from "node:crypto";

const FOLDER = "website-ankauf";

export function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME?.trim() && process.env.CLOUDINARY_API_KEY?.trim() && process.env.CLOUDINARY_API_SECRET?.trim());
}

export function isAnkaufPhotoUrl(value) {
  if (typeof value !== "string" || value.length > 1000) return false;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (!cloud) return false;
  try {
    const url = new URL(value);
    const prefix = `/${cloud}/image/upload/`;
    const path = url.pathname.slice(prefix.length);
    return url.origin === "https://res.cloudinary.com" && !url.username && !url.password && !url.search && !url.hash
      && url.pathname.startsWith(prefix)
      && /^((v\d+)\/)?website-ankauf\/[a-f0-9-]+\.jpg$/.test(path);
  } catch {
    return false;
  }
}

export async function uploadAnkaufPhoto(data) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = randomUUID();
  const signed = `folder=${FOLDER}&public_id=${publicId}&timestamp=${timestamp}`;
  const signature = createHash("sha1").update(signed + process.env.CLOUDINARY_API_SECRET.trim()).digest("hex");
  const form = new FormData();
  form.append("file", new Blob([data], { type: "image/jpeg" }), `${publicId}.jpg`);
  form.append("folder", FOLDER);
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", process.env.CLOUDINARY_API_KEY.trim());
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, {
    method: "POST",
    body: form,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
  });
  const result = await response.json();
  if (!response.ok || !isAnkaufPhotoUrl(result.secure_url)) throw new Error("Cloudinary upload failed");
  return result.secure_url;
}
