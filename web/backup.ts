import { appRoot } from "./platform.ts";
import { t } from "./request.ts";

// v1 = magic | random salt (16) | random IV (12) | ciphertext | GCM tag (16).
// Authenticate the complete header and verify the tag before any restore request.
const magic = new TextEncoder().encode("TH0UGHTS1");
const saltEnd = magic.length + 16;
const headerSize = saltEnd + 12;
const limit = 128 * 1024 * 1024;
async function derive(password: string, header: Uint8Array<ArrayBuffer>) {
  const raw = new TextEncoder().encode(password);
  const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, [
    "deriveKey",
  ]);
  raw.fill(0);
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: header.slice(magic.length, saltEnd),
      iterations: 600000,
      hash: "SHA-256",
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return {
    key,
    params: {
      name: "AES-GCM",
      iv: header.slice(saltEnd),
      additionalData: header,
    },
  };
}
export async function downloadEncrypted(password: string) {
  if (!globalThis.crypto?.subtle) throw Error(t("backup_https"));
  if (password.trim().length < 16) throw Error(t("backup_length"));
  const response = await fetch(appRoot + "/api/v1/backup", {
    cache: "no-store",
    redirect: "error",
    mode: "same-origin",
  });
  if (!response.ok || !response.body)
    throw Error(t(response.status === 403 ? "forbidden" : "internal_error"));
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    if (Number(response.headers.get("content-length")) > limit)
      throw Error(t("backup_limit"));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error(t("backup_limit"));
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  if (
    !size ||
    !response.headers.get("content-type")?.startsWith("application/zip")
  )
    throw Error(t("internal_error"));
  const header = crypto.getRandomValues(new Uint8Array(headerSize));
  header.set(magic);
  const { params, key } = await derive(password, header);
  const bytes = await new Blob(chunks).arrayBuffer();
  chunks.length = 0;
  const encrypted = await crypto.subtle.encrypt(params, key, bytes);
  new Uint8Array(bytes).fill(0);
  const link = document.createElement("a");
  link.download =
    "th0ughts-" + new Date().toISOString().slice(0, 10) + ".tbackup";
  link.href = URL.createObjectURL(
    new Blob([header, encrypted], { type: "application/octet-stream" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
export async function openBackup(file: File, password: string) {
  if (!globalThis.crypto?.subtle) throw Error(t("backup_https"));
  if (file.size > limit + headerSize + 16) throw Error(t("backup_limit"));
  const bytes = await file.arrayBuffer();
  const header = new Uint8Array(bytes.slice(0, headerSize));
  if (!password || !magic.every((b, i) => header[i] === b))
    throw Error(t("backup_invalid"));
  const { params, key } = await derive(password, header);
  try {
    return await crypto.subtle.decrypt(
      params,
      key,
      new Uint8Array(bytes, headerSize),
    );
  } catch {
    throw Error(t("backup_invalid"));
  }
}
