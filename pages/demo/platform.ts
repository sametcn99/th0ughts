// Only the Pages bundle uses this module. Reader links stay anonymous across
// full navigations, fragment loads and API calls, including comment images.
const demo = new URL("../", import.meta.url).pathname;
export const readerRoot = demo + "app/reader/";
export const appRoot = location.pathname.startsWith(readerRoot)
  ? readerRoot.slice(0, -1)
  : demo + "app";
export const shareRoot = demo;
export const assetRoot = demo + "assets/";
export const storagePrefix = "th0ughts-demo:";
// As with the validation frames, preserve the origin for the service worker.
// Scripts, forms, popups and top navigation remain disabled.
export const previewSandbox = "allow-same-origin";
export const simulatePasskey = true;

export const mediaDefaults = {
  kind: "disk",
  endpoint: "s3.example.invalid",
  bucket: "th0ughts-demo",
  access: "demo-only",
  secret: "demo-only",
  tls: true,
};
const state = JSON.parse(document.querySelector("#state")!.textContent!);
if (state.owner && document.querySelector("#settings")) {
  const response = await fetch(appRoot + "/demo/media");
  if (response.ok) {
    const { kind, bucket } = await response.json();
    if (kind === "S3") {
      Object.assign(mediaDefaults, {
        kind,
        endpoint: bucket.endpoint,
        bucket: bucket.bucket,
        tls: bucket.tls,
      });
    }
  }
}
