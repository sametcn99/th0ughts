// The server sends only active integrations on eligible anonymous pages.
(() => {
  if (
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1" ||
    navigator.globalPrivacyControl === true
  )
    return;
  const config = document.getElementById("analytics-config");
  const trackers = JSON.parse(config.textContent);
  const choice = document.getElementById("analytics-choice");
  let started = false;
  function start() {
    if (started) return;
    started = true;
    for (const tracker of trackers) {
      try {
        install(tracker);
      } catch {
        console.warn("Analytics setup failed", tracker.provider);
      }
    }
  }
  if (!choice) return start();

  const key = "th0ughts:analytics";
  const version = config.dataset.version;
  const [edit, deny, accept] = choice.querySelectorAll("button");
  const prompt = choice.querySelector("section");
  prompt.querySelector("strong").textContent = trackers
    .map((t) => t.name)
    .join(", ");
  function show(open) {
    edit.hidden = open;
    prompt.hidden = !open;
  }
  function decide(approved) {
    try {
      localStorage.setItem(key, approved ? version : "deny");
    } catch {}
    show(false);
    edit.focus();
    if (approved) start();
    else if (started) location.reload();
  }
  edit.onclick = () => {
    show(true);
    deny.focus();
  };
  accept.onclick = () => decide(true);
  deny.onclick = () => decide(false);
  let saved;
  try {
    saved = localStorage.getItem(key);
  } catch {}
  choice.hidden = false;
  show(saved !== version && saved !== "deny");
  if (saved === version) start();
  window.addEventListener("storage", (e) => {
    if (started && (e.key === key || e.key === null) && e.newValue !== version)
      location.reload();
  });

  function install({ provider, id, host, src, attrs, flags = {} }) {
    const script = document.createElement("script");
    script.async = true;
    script.src = src;
    for (const [key, value] of Object.entries(attrs))
      script.setAttribute(key, value);
    switch (provider) {
      case "umami":
        for (const key of [
          "excludeSearch",
          "excludeHash",
          "performance",
          "errors",
        ])
          if (flags[key]) script.dataset[key] = "true";
        break;
      case "gtm":
        (window.dataLayer ||= []).push({
          "gtm.start": Date.now(),
          event: "gtm.js",
        });
        break;
      case "ga4":
        window.dataLayer ||= [];
        window.gtag ||= function () {
          window.dataLayer.push(arguments);
        };
        window.gtag("js", new Date());
        window.gtag("config", id, {
          allow_google_signals: !!flags.signals,
          allow_ad_personalization_signals: !!flags.ads,
          ...(flags.debug && { debug_mode: true }),
        });
        break;
      case "plausible": {
        const queue = (window.plausible = (...args) => queue.q.push(args));
        queue.q = [];
        queue.init = (options) => {
          queue.o = options;
        };
        queue.init(flags);
        break;
      }
      case "matomo": {
        const q = (window._paq ||= []);
        if (!flags.cookies) q.push(["disableCookies"]);
        q.push(
          ["setTrackerUrl", host + "/matomo.php"],
          ["setSiteId", id],
          ["trackPageView"],
        );
        if (flags.links) q.push(["enableLinkTracking"]);
        if (flags.heartbeat) q.push(["enableHeartBeatTimer"]);
        break;
      }
      case "posthog": {
        const ph = (window.posthog = []);
        ph.__SV = 1;
        ph._i = [
          [
            id,
            {
              api_host: host,
              capture_pageview: true,
              autocapture: !!flags.autocapture,
              disable_session_recording: !flags.recording,
              person_profiles: "identified_only",
            },
            undefined,
          ],
        ];
        break;
      }
      case "fathom":
        if (flags.currentURL) script.dataset.canonical = "false";
        break;
      case "swetrix":
        script.onload = () => {
          window.swetrix.init(id, {
            apiURL: host + "/log",
            events: { outboundLinks: !!flags.outboundLinks },
          });
          window.swetrix.trackViews();
        };
        break;
      case "counter":
        script.dataset.utcoffset ??= String(
          -new Date().getTimezoneOffset() / 60,
        );
        break;
      case "datafast":
        script.dataset.domain ??= location.hostname;
        break;
      case "clarity": {
        const clarity = (window.clarity = (...args) => clarity.q.push(args));
        clarity.q = [];
        break;
      }
      case "yandex": {
        const ym = (window.ym = (...args) => ym.a.push(args));
        ym.a = [];
        ym.l = Date.now();
        ym(Number(id), "init", {
          trackLinks: !!flags.links,
          clickmap: !!flags.clickmap,
          accurateTrackBounce: !!flags.bounce,
        });
        break;
      }
      case "openpanel": {
        const op = (window.op = (...args) => op.q.push(args));
        op.q = [];
        op("init", {
          clientId: id,
          apiUrl: host,
          trackScreenViews: true,
          trackOutgoingLinks: !!flags.outboundLinks,
        });
        break;
      }
      case "amplitude":
        script.onload = () =>
          window.amplitude
            .init(id, {
              serverZone: flags.eu ? "EU" : "US",
              autocapture: false,
            })
            .promise.then(() =>
              window.amplitude.track("Page Viewed", { url: location.href }),
            );
        break;
      case "mixpanel": {
        const mp = (window.mixpanel = []);
        mp.__SV = 1.2;
        mp._i = [
          [
            id,
            {
              track_pageview: true,
              ...(flags.eu && { api_host: "https://api-eu.mixpanel.com" }),
            },
            "mixpanel",
          ],
        ];
        break;
      }
    }
    document.head.append(script);
  }
})();
