const acClasses = new Set(["1A", "2A", "3A", "3E", "CC", "EC", "EA"]);
const nonAcClasses = new Set(["SL", "FC", "2S"]);

export const remainingStepTime = (startedAt) => Math.max(0, 2000 - (performance.now() - startedAt));

export function waitForStep(startedAt, existingDelay = 0) {
  const ms = Math.max(existingDelay, remainingStepTime(startedAt));
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, Math.ceil(ms))) : Promise.resolve();
}

export async function clickAfterStep(target, startedAt, isCurrent, existingDelay = 0) {
  const findButton = typeof target === "function" ? target : () => target;
  let clickedManually = false;
  const trackClick = (event) => {
    if (event.isTrusted && findButton()?.contains(event.target)) clickedManually = true;
  };
  document.addEventListener("click", trackClick, true);
  try {
    await waitForStep(startedAt, existingDelay);
    if (clickedManually) return true;
    const button = findButton();
    if (!isCurrent() || !button?.isConnected || !button.getClientRects().length ||
        button.matches(':disabled, [aria-disabled="true"]')) return false;
    button.click();
    return true;
  } finally {
    document.removeEventListener("click", trackClick, true);
  }
}

export function travelClassCode(label) {
  const value = String(label ?? "").trim().toUpperCase();
  const code = /\(([A-Z0-9]{2})\)/.exec(value)?.[1] ?? value;
  return acClasses.has(code) || nonAcClasses.has(code) ? code : "";
}

export function isoDay(value) {
  const text = String(value ?? "").trim();
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(text);
  const year = parts?.[3].length === 2 ? String(Number(parts[3]) + (Number(parts[3]) >= 50 ? 1900 : 2000)) : parts?.[3];
  const iso = parts ? [year, parts[2].padStart(2, "0"), parts[1].padStart(2, "0")].join("-") : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const date = new Date(iso + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : "";
}

export function bookingTime(date, time) {
  const day = isoDay(date);
  const value = String(time ?? "");
  if (!day || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return null;
  return Date.parse(day + "T" + (value.length === 5 ? value + ":00" : value) + "+05:30");
}

export function bookingTimeLabel(timestamp) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium", hour12: false
  }).format(timestamp) + " IST";
}

export function isTrainResults(address) {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && ["irctc.co.in", "www.irctc.co.in"].includes(url.host) &&
      /^\/nget\/(?:booking\/)?train-list\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}
