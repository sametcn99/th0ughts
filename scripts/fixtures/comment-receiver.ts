import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

// Single-process fixture. Only IDs survive processing. Use a durable transaction
// for the deduplication record and downstream work in a production receiver.
export function commentReceiver(secret: string) {
  const seen = new Map<string, number>();
  return function accept(
    headers: IncomingHttpHeaders,
    body: Buffer,
    now = Date.now(),
  ) {
    const ts = headers["x-th0ughts-timestamp"];
    const sig = headers["x-th0ughts-signature"];
    if (
      typeof ts !== "string" ||
      !/^\d+$/.test(ts) ||
      Math.abs(now / 1000 - Number(ts)) > 300 ||
      typeof sig !== "string" ||
      !/^v1=[a-f0-9]{64}$/.test(sig)
    )
      return null;
    const expected = createHmac("sha256", secret)
      .update(ts + ".")
      .update(body)
      .digest();
    if (!timingSafeEqual(expected, Buffer.from(sig.slice(3), "hex")))
      return null;
    let event;
    try {
      event = JSON.parse(body.toString("utf8"));
    } catch {
      return null;
    }
    if (
      !event ||
      typeof event.id !== "string" ||
      !event.id ||
      typeof event.data?.id !== "string"
    )
      return null;
    for (const [id, expires] of seen) if (expires <= now) seen.delete(id);
    if (seen.has(event.id)) return "duplicate";
    seen.set(event.id, now + 24 * 60 * 60 * 1000);
    return event;
  };
}
