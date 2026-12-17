import {i as isIrctcPage} from "./constants-GZELFhFh.js";

function mountClock() {
  const id = "rail-journey-ist-clock";
  if (!isIrctcPage(location.href) || document.getElementById(id)) return;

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
