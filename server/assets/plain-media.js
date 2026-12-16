// Keep the original link usable without JavaScript. A native dialog needs no
// stylesheet or scripted transforms and the full-size image opens directly.
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest(".entry a, .comment-images a");
  if (!link || !link.querySelector("img.attachment, .comment-images img") || !window.HTMLDialogElement?.prototype.showModal) return;
  event.preventDefault();
  const { messages } = JSON.parse(document.querySelector("#state").textContent);
  const alt = link.querySelector("img").alt || messages.viewer_image;
  const dialog = document.createElement("dialog");
  dialog.className = "media-viewer";
  dialog.setAttribute("aria-label", alt);
  const close = document.createElement("button");
  close.textContent = messages.close;
  close.onclick = () => dialog.close();
  const original = document.createElement("a");
  original.href = link.href;
  const image = new Image();
  image.src = link.dataset.still || link.href;
  image.alt = alt;
  image.width = Math.min(960, document.documentElement.clientWidth - 80);
  original.append(image, document.createElement("br"), messages.viewer_open.replace("{name}", alt));
  dialog.append(close, document.createElement("hr"), original);
  if (link.dataset.still) {
    const animate = document.createElement("button");
    animate.textContent = messages.viewer_animation;
    animate.setAttribute("aria-pressed", "false");
    animate.onclick = () => {
      const play = animate.getAttribute("aria-pressed") === "false";
      image.src = play ? link.href : link.dataset.still;
      animate.setAttribute("aria-pressed", String(play));
    };
    const controls = document.createElement("p");
    controls.append(animate);
    dialog.append(controls);
  }
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (link.isConnected) link.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
});
