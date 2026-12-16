// Scope is restricted to demo/app/. The handbook, installer, demo toolbar
// and static resources remain ordinary GitHub Pages files.
import { posts } from "./posts.js";
importScripts("./wasm_exec.js");
const scope = new URL(self.registration.scope);
const assets = new URL("../assets/", scope).pathname;
const decoder = new TextDecoder();
let db, boot, loaded;
let queue = Promise.resolve();
function serial(fn) {
  const next = queue.then(fn);
  queue = next.catch(() => {
    loaded = false;
  });
  return next;
}

function database() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("th0ughts-demo-v1", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("site");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
}

function read() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("site");
    const store = tx.objectStore("site");
    const keys = store.getAllKeys(),
      rows = store.getAll();
    tx.oncomplete = () =>
      resolve(keys.result.map((key, i) => [key, rows.result[i]]));
    tx.onabort = () => reject(tx.error);
  });
}

function commit(changes, reset = false) {
  if (!changes) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("site", "readwrite");
    const store = tx.objectStore("site");
    if (reset) store.clear();
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) store.delete(key);
      else store.put(value, key);
    }
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

async function start() {
  db = await database();
  const response = await fetch("./app.wasm.gz?v=" + DEMO_REVISION);
  if (!response.ok) throw Error("Missing demo module");
  const raw = await response.arrayBuffer();
  // Some static hosts transparently decompress .gz responses.
  const bytes =
    new Uint8Array(raw)[0] === 31
      ? await new Response(
          new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).arrayBuffer()
      : raw;
  const go = new Go();
  const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
  go.run(instance);
  if (!self.demoRequest) throw Error("Demo failed to initialize");
}

async function initialize(lang = "en", reset = false, setup = false) {
  await (boot ??= start().catch((e) => {
    boot = null;
    throw e;
  }));
  if (loaded && !reset) return;
  const rows = reset ? [] : await read();
  const msg = { rows, lang, setup, posts };
  if (!rows.length && !setup) {
    msg.picture = new Uint8Array(
      await (await fetch("./wave.jpg")).arrayBuffer(),
    );
  }
  const result = demoRequest(msg);
  if (!result) throw Error("Could not open demo");
  await commit(result.changes, reset);
  loaded = true;
}

self.addEventListener("message", (event) => {
  const source = new URL(event.source.url);
  if (
    source.origin !== scope.origin ||
    source.pathname.replace(/index\.html$/, "") !==
      new URL("../", scope).pathname
  )
    return;
  const { action, lang } = event.data;
  if (!["open", "reset", "setup"].includes(action)) return;
  event.waitUntil(
    serial(() => initialize(lang, action !== "open", action === "setup")).then(
      () => event.ports[0].postMessage(true),
      () => event.ports[0].postMessage(false),
    ),
  );
});

function rebase(html, base) {
  return html
    .replace(
      /(\s(?:href|src|srcset|action|data-still)=")\/(?!\/)([^"]*)"/g,
      (_, attr, rest) => {
        if (rest.startsWith("assets/"))
          return attr + assets + rest.slice(7) + '"';
        if (rest.startsWith("?view=public&"))
          return attr + scope.pathname + "reader/" + rest + '"';
        return (
          attr +
          base +
          rest.replaceAll(", /media/", ", " + base + "media/") +
          '"'
        );
      },
    )
    .replace('"viewerModule":"/assets/', '"viewerModule":"' + assets);
}

async function route(event, url) {
  await initialize();
  const request = event.request;
  const readerPath = scope.pathname + "reader/";
  const base = url.pathname.startsWith(readerPath)
    ? readerPath
    : scope.pathname;
  // Keep readers anonymous even for a request targeting an owner path.
  const client = event.clientId && (await self.clients.get(event.clientId));
  const reader =
    base === readerPath ||
    (request.mode !== "navigate" &&
      !!client &&
      new URL(client.url).pathname.startsWith(readerPath));
  const path = "/" + url.pathname.slice(base.length) + url.search;
  const method = request.method;
  if (!["GET", "POST", "PUT", "DELETE", "HEAD"].includes(method))
    return new Response(null, { status: 405 });
  if (
    !["GET", "HEAD"].includes(method) &&
    request.headers.get("x-th0ughts-request") !== "1"
  )
    return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > 128 * 1024 * 1024)
    return Response.json({ error: "invalid_input" }, { status: 413 });
  const result = demoRequest({
    path,
    method,
    reader,
    headers: Object.fromEntries(request.headers),
    body: new Uint8Array(await request.arrayBuffer()),
  });
  if (!result) throw Error("Demo request failed");
  await commit(result.changes);
  if (result.mail) client?.postMessage({ mail: result.mail });
  if (path === "/auth/otp-begin" || path === "/auth/otp-finish")
    client?.postMessage({ authenticator: true });
  const { status, headers } = result;
  headers["Cache-Control"] = "no-store";
  headers["Referrer-Policy"] = "no-referrer";
  const type = headers["Content-Type"] || "";
  let body = result.body;
  if (type.startsWith("text/html")) body = rebase(decoder.decode(body), base);
  if (type.startsWith("application/vnd.th0ughts.timeline+json")) {
    const page = JSON.parse(decoder.decode(body));
    page.items = rebase(page.items, base);
    body = JSON.stringify(page);
  }
  return new Response(
    [204, 304].includes(status) || method === "HEAD" ? null : body,
    { status, headers },
  );
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (!url.href.startsWith(scope.href)) return;
  event.respondWith(
    serial(() => route(event, url)).catch(() =>
      Response.json({ error: "internal_error" }, { status: 503 }),
    ),
  );
});
