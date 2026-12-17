(() => {
  if (globalThis.railFormKitWatcher) return;
  globalThis.railFormKitWatcher = true;

  function mountClock() {
    const id = "rail-journey-ist-clock";
    if (document.getElementById(id)) return;

    const host = document.createElement("div");
    host.id = id;
    Object.assign(host.style, {
      all: "initial", position: "fixed", left: "12px", bottom: "12px",
      zIndex: "10000", pointerEvents: "none"
    });
    const shadow = host.attachShadow({mode: "open"});
    const badge = document.createElement("span");
    badge.setAttribute("role", "timer");
    badge.setAttribute("aria-label", "Device time in Indian Standard Time");
    badge.setAttribute("aria-live", "off");
    Object.assign(badge.style, {
      display: "inline-flex", alignItems: "center", gap: "7px", padding: "6px 10px",
      border: "1px solid #36537f", borderRadius: "6px", background: "#1a3c6e", color: "#fff",
      font: "600 13px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace",
      fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", boxShadow: "0 2px 7px #0003"
    });
    const clock = document.createElement("time");
    const zone = document.createElement("span");
    zone.textContent = "IST";
    zone.style.opacity = "0.8";
    badge.append(clock, zone);
    shadow.append(badge);
    document.body.append(host);

    const format = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata", hourCycle: "h23", hour: "2-digit",
      minute: "2-digit", second: "2-digit"
    });
    function draw() {
      if (!host.isConnected) return;
      const now = Date.now();
      clock.textContent = format.format(now);
      setTimeout(draw, 1000 - now % 1000);
    }
    draw();
  }

  mountClock();

  const setting = "rail-form-kit-auto-fill";
  const stages = [
    ["login", 'input[type="password"]:is(#pwd, [formcontrolname="password"], [placeholder="Password" i], [autocomplete="current-password"])'],
    ["prompt", '.ui-dialog, .p-dialog, [role="dialog"], [role="alertdialog"]'],
    ["payment", ".bank-type"],
    ["review", "#review, app-review"],
    ["passengers", 'app-passenger input[placeholder="Name"], app-passenger-input input[placeholder="Name"], input[formcontrolname="passengerName"], p-autocomplete[formcontrolname="passengerName"] input'],
    ["results", "app-train-avl-enq, [data-train-card]"],
    ["journey", 'p-autocomplete[formcontrolname="origin"] input, #origin input, input[formcontrolname="fromStation"], input[aria-label^="Enter From station" i], input[placeholder="From" i]']
  ];
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Rail Journey Autofill";
  button.style.cssText = "all:initial;position:fixed;bottom:16px;right:16px;z-index:2147483640;" +
    "border-radius:8px;padding:10px 14px;background:#234438;color:white;font:600 14px system-ui;cursor:pointer";
  button.addEventListener("click", (event) => {
    if (event.isTrusted) browser.runtime.sendMessage({type: "open-form-kit"}).catch(() => {});
  });

  let current;
  let timer;
  let scheduled;
  function clearSchedule() {
    clearTimeout(scheduled);
    scheduled = undefined;
  }

  async function report(state) {
    const reply = await browser.runtime.sendMessage({type: "irctc-form-ready", stage: state.stage});
    if (state !== current || !reply?.refreshAt) return;
    clearSchedule();
    scheduled = setTimeout(() => {
      scheduled = undefined;
      if (current === state && location.pathname === state.path) void report(state).catch(() => {});
    }, Math.min(2_147_483_647, Math.max(10, reply.refreshAt - Date.now())));
  }

  browser.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== browser.runtime.id || sender.url !== browser.runtime.getURL("popup.html")) return;
    if (message?.type === "booking-rescan") {
      clearSchedule();
      current = null;
      scan();
      return Promise.resolve(true);
    }
    if (message?.type === "booking-cancel") {
      clearSchedule();
      return Promise.resolve(true);
    }
  });

  function scan() {
    for (const [stage, selector] of stages) {
      if (stage === "login" && !document.querySelector(
        'input:is(#userId, [formcontrolname="userId"], [name="userid" i], [placeholder="User Name" i], [placeholder="Username" i], [autocomplete="username"])'
      )) continue;
      const field = [...document.querySelectorAll(selector)].find((node) =>
        node.getClientRects().length && getComputedStyle(node).visibility === "visible" &&
        !node.closest('[aria-hidden="true"]') &&
        (stage !== "prompt" || /confirm|boarding|captcha|otp|sign in|log\s*in/i.test(node.textContent)));
      if (!field) continue;
      if (current?.path !== location.pathname || current.stage !== stage || current.field !== field) {
        clearSchedule();
        current = {path: location.pathname, stage, field};
        void report(current).catch(() => {});
      }
      return;
    }
    current = null;
    clearSchedule();
  }

  const observer = new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      scan();
    }, 40);
  });
  function update(value) {
    const enabled = value === true;
    if (enabled && !button.isConnected) document.body.append(button);
    else if (!enabled) button.remove();
    current = null;
    scan();
  }
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && setting in changes) update(changes[setting].newValue);
  });
  browser.storage.local.get(setting).then((stored) => update(stored[setting])).catch(() => {});
  observer.observe(document.body, {childList: true, subtree: true, attributes: true,
    attributeFilter: ["hidden", "aria-hidden", "class", "style"]});
  window.addEventListener("pageshow", scan);
  window.addEventListener("popstate", scan);
})();
