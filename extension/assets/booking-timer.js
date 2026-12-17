import {I as selectors} from "./constants-GZELFhFh.js";
import {bookingTime, bookingTimeLabel, isoDay, isTrainResults, travelClassCode} from "./booking-time.js";
import {blockingDialog, dismissRetryNotice, isVisible, newestRetry, retryDelay, retryNotices} from "./booking-retry.js";

const runWindow = 20_000;
const retryWindow = 45_000;
const maxTimeout = 2_147_483_647;
const timerMessages = ["TIMED_BOOKING_CANCEL", "TIMED_BOOKING_STATUS"];
let job;

const words = (value) => String(value ?? "").trim().replace(/\s+/g, " ");
const rendered = (node) => words(node?.innerText || node?.textContent);
const visibleAll = (selector, root = document) => [...root.querySelectorAll(selector)].filter(isVisible);
const unique = (nodes) => nodes.length === 1 ? nodes[0] : undefined;
const controls = (nodes) => nodes.filter((node) =>
  !node.closest('[disabled], [aria-disabled="true"], .disable-book, .ui-state-disabled, .p-disabled'));

function matchesQuota(quota) {
  const quotas = visibleAll(selectors.QUOTA.join(","));
  return quotas.some((node) => {
    const label = node.querySelector(".ui-dropdown-label, .p-dropdown-label, .p-select-label");
    const current = node instanceof HTMLSelectElement ? node.selectedOptions[0]?.textContent : label?.textContent;
    return words(current ?? node.value ?? node.textContent).toLowerCase() === quota;
  });
}

function stationMatches(field, value) {
  const tokens = (station) => station.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const label = tokens(String(field.value ?? ""));
  const station = tokens(value);
  return Boolean(station && (label !== station || !/^[A-Z0-9]{2,6}$/.test(station)) &&
    (" " + label + " ").includes(" " + station + " "));
}

function matchesResults(plan) {
  if (!isTrainResults(location.href) || !matchesQuota(plan.quota)) return false;
  const from = visibleAll(selectors.FROM_STATION.join(",")).find((node) => node instanceof HTMLInputElement);
  const to = visibleAll(selectors.TO_STATION.join(",")).find((node) => node instanceof HTMLInputElement);
  const day = visibleAll(selectors.JOURNEY_DATE.join(",")).find((node) => node instanceof HTMLInputElement);
  return from && to && day && stationMatches(from, plan.from) && stationMatches(to, plan.to) &&
    isoDay(day.value) === plan.date;
}

function trainCard(plan) {
  return unique(visibleAll("app-train-avl-enq, [data-train-card]").filter((card) => {
    const heading = card.querySelector(".train-heading, [data-train-heading]");
    return heading && heading.textContent.split(/\D+/).includes(plan.train);
  }));
}

function classMatches(node, plan) {
  return node?.getAttribute("data-travel-class") === plan.code ||
    travelClassCode(words(node?.textContent)) === plan.code;
}

function classRefresh(card, plan) {
  const tiles = visibleAll(".pre-avl, [data-travel-class], p-tabmenu .ui-tabmenuitem, p-tabmenu .p-tabmenuitem, [role='tab']", card)
    .filter((node) => classMatches(node, plan));
  const uniqueTiles = tiles.filter((node) => !tiles.some((item) => node !== item && item.contains(node)));
  const refreshTiles = uniqueTiles.filter((node) => /\brefresh\b/i.test(words(node.textContent)) ||
    node.querySelector('[title*="refresh" i], [aria-label*="refresh" i]'));
  const tile = unique(controls(refreshTiles.length ? refreshTiles : uniqueTiles));
  if (!tile) return;
  const refresh = controls(visibleAll("button, [role='button'], a", tile)).find((node) =>
    /\brefresh\b/i.test(words(node.getAttribute("title") || node.getAttribute("aria-label") || node.textContent)));
  return refresh ?? tile;
}

function dateTiles(card, plan) {
  const items = visibleAll("td.link, td .pre-avl, td .avlDay, [data-availability-date]", card);
  const monthDay = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", day: "numeric", month: "short"})
    .format(new Date(plan.date + "T12:00:00Z")).split(" ");
  const [day, month] = monthDay;
  const label = new RegExp("\\b(?:0?" + Number(day) + "[\\s,-]+" + month + "[a-z]*|" +
    month + "[a-z]*[\\s,-]+0?" + Number(day) + ")\\b", "i");
  const numeric = plan.date.split("-").reverse().join("/");
  const dates = items.filter((node) => node.hasAttribute("data-availability-date") ?
    node.getAttribute("data-availability-date") === plan.date :
    label.test(rendered(node)) || rendered(node).split(" ").includes(numeric));
  return dates.filter((node) => !dates.some((other) => other !== node && other.contains(node)));
}

function selectDate(tile) {
  const action = tile.matches("td.link") ?
    unique(controls(visibleAll(".pre-avl", tile))) ??
      unique(controls(visibleAll('button, [role="button"]', tile))) ?? tile : tile;
  action.click();
}

function statusLooksAvailable(node) {
  const label = rendered(node);
  return /\b(?:available|avl|curr[_\s-]*avbl)[\s\-–:]*0*[1-9]\d*\b/i.test(label) &&
    !/\b(?:not available|regret|wl|rac|cancelled|departed)\b/i.test(label);
}

function classStillMatches(card, plan) {
  const active = visibleAll('p-tabmenu .ui-state-active, p-tabmenu .p-highlight, p-tabmenu .p-tabmenuitem-active, [role="tab"][aria-selected="true"]', card)
    .filter((node) => travelClassCode(words(node.textContent)));
  return !active.length || active.every((node) => classMatches(node, plan));
}

function hasPrompt() {
  return Boolean(blockingDialog() || hasChallenge());
}

function hasChallenge() {
  return visibleAll('input[type="password"], app-captcha, input[placeholder*="captcha" i], img[alt*="captcha" i], ' +
    'input[autocomplete="one-time-code"], input[formcontrolname="otp"], input[name="otp" i]').length > 0;
}

function snapshot() {
  if (!job) return {success: true, phase: "idle"};
  return {success: true, phase: job.phase, message: job.message, opening: job.plan.opening,
    train: job.plan.train, code: job.plan.code};
}

export function isTimedBookingActive() {
  return job && ["preparing", "armed", "waiting", "refreshing", "booking", "retrying"].includes(job.phase);
}

function finish(current, phase, message) {
  if (job !== current) return;
  clearTimeout(current.timeout);
  clearTimeout(current.deadline);
  clearTimeout(current.retryTimer);
  current.observer?.disconnect();
  document.removeEventListener("click", current.onUserClick, true);
  current.phase = phase;
  current.message = message;
}

function begin(current) {
  if (job !== current || current.phase !== "armed") return;
  const now = Date.now();
  if (now < current.plan.opening) {
    schedule(current);
    return;
  }
  if (now >= current.plan.opening + runWindow) {
    finish(current, "stopped", "The scheduled time passed before the timer could start.");
    return;
  }

  const {plan} = current;
  const previous = new Map();
  let retries = 0;
  let handled = retryNotices(true);
  let closesAt = plan.opening + runWindow;
  current.phase = "waiting";
  current.message = "Scheduled time reached. Waiting for matching results.";
  current.onUserClick = (event) => {
    if (event.isTrusted) finish(current, "stopped", "Timer stopped because the results page was used manually.");
  };
  document.addEventListener("click", current.onUserClick, true);
  let dateSelected = false;
  let bookSubmitted = false;

  function handoff() {
    finish(current, "opened", "Book Now clicked. Waiting for passenger details.");
    const passengerStartedAt = bookingAdvanced() ? performance.now() : undefined;
    void Promise.resolve().then(() => current.continueBooking(passengerStartedAt)).catch((error) => {
      if (job === current) current.message = error.message || "Open passenger details and continue on IRCTC.";
    });
  }

  function retry(notice) {
    const delay = retryDelay(notice, retries + 1, current.phase === "refreshing");
    if (retries >= 2 || Date.now() + delay >= plan.opening + retryWindow) {
      finish(current, "stopped", "IRCTC is still asking you to try again. Check the site before retrying.");
      return;
    }
    retries++;
    handled = retryNotices(true);
    current.phase = "retrying";
    current.message = "IRCTC asked to try again. Retrying availability in " + delay / 1000 + " seconds.";
    closesAt = plan.opening + retryWindow;
    clearTimeout(current.deadline);
    current.deadline = setTimeout(proceed, closesAt - Date.now());
    current.retryTimer = setTimeout(() => {
      if (job !== current || current.phase !== "retrying") return;
      if (bookSubmitted && bookingAdvanced()) {
        handoff();
        return;
      }
      if (!matchesResults(plan) || hasChallenge() || !dismissRetryNotice(notice)) {
        finish(current, "stopped", "Check the IRCTC message and the current train results.");
        return;
      }
      current.phase = "waiting";
      dateSelected = false;
      bookSubmitted = false;
      previous.clear();
      proceed();
    }, delay);
  }

  function proceed() {
    if (job !== current || !["waiting", "refreshing", "booking", "retrying"].includes(current.phase)) return;
    if (bookSubmitted && bookingAdvanced()) {
      handoff();
      return;
    }
    if (Date.now() >= closesAt) {
      finish(current, "stopped", "Book Now was unavailable during the opening window.");
      return;
    }
    if (current.phase === "retrying") return;
    const result = trainCard(plan);
    const notices = retryNotices(current.phase === "refreshing" ||
      (current.phase === "waiting" && handled.some(({availability}) => availability)));
    const notice = newestRetry(notices, handled);
    if (notice && matchesResults(plan) && !hasChallenge()) {
      retry(notice);
      return;
    }
    const dialog = blockingDialog();
    if (dialog || hasChallenge()) {
      if (!hasChallenge() && notices.some(({element}) => dialog?.contains(element)) && !notice) return;
      if (current.phase === "booking" && !notice) {
        handoff();
        return;
      }
      finish(current, "stopped", "Review the current IRCTC results or prompt.");
      return;
    }
    if (current.phase === "booking") return;
    if (!result || !matchesResults(plan)) return;
    if (current.phase === "waiting") {
      const refresh = classRefresh(result, plan);
      if (!refresh) return;
      for (const node of dateTiles(result, plan)) previous.set(node, rendered(node));
      current.phase = "refreshing";
      current.message = "Class refreshed. Waiting for availability on the selected date.";
      handled = retryNotices(true);
      refresh.click();
      if (newestRetry(retryNotices(true), handled) || hasPrompt()) return;
    }
    if (!classStillMatches(result, plan)) return;
    if (!dateSelected) {
      const tile = unique(controls(dateTiles(result, plan)));
      const fresh = tile && (!previous.has(tile) || previous.get(tile) !== rendered(tile));
      if (!tile || !fresh || (plan.confirmedOnly && !statusLooksAvailable(tile))) return;
      dateSelected = true;
      selectDate(tile);
      current.message = "Travel date selected. Waiting for Book Now to enable.";
    }
    const activeCard = trainCard(plan);
    if (!activeCard || !classStillMatches(activeCard, plan) || !matchesResults(plan)) return;
    const book = unique(controls(visibleAll("button, a[role='button']", activeCard))
      .filter((node) => /^book now$/i.test(words(node.textContent))));
    if (!book || hasPrompt()) return;
    current.phase = "booking";
    current.message = "Book Now clicked. Waiting for IRCTC to respond.";
    bookSubmitted = true;
    handled = retryNotices(false);
    book.click();
    if (bookingAdvanced()) handoff();
  }

  current.observer = new MutationObserver(proceed);
  current.observer.observe(document.body, {childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["class", "style", "hidden", "disabled", "aria-disabled", "aria-selected",
      "aria-hidden", "data-availability-date"]});
  current.deadline = setTimeout(proceed, plan.opening + runWindow - now);
  proceed();
}

function bookingAdvanced() {
  return /\/nget\/(?:booking\/)?(?:psgninput|passenger-details)\/?$/.test(location.pathname) ||
    visibleAll("app-passenger, app-passenger-input").length > 0;
}

function schedule(current) {
  current.timeout = setTimeout(() => begin(current), Math.min(maxTimeout, current.plan.opening - Date.now()));
}

function bookingPlan(journey, opening) {
  const date = isoDay(journey?.journeyDate);
  const code = travelClassCode(journey?.travelClass);
  const plan = {train: words(journey?.trainNumber), date, code, opening,
    quota: words(journey?.quota).toLowerCase(),
    from: words(journey?.fromStationCode).toUpperCase(), to: words(journey?.toStationCode).toUpperCase()};
  return date && code && plan.quota && /^\d{5}$/.test(plan.train) && plan.from && plan.to ? plan : null;
}

export function startImmediateBooking(journey, continueBooking) {
  if (isTimedBookingActive()) return;
  const plan = bookingPlan(journey, Date.now());
  if (!plan) return;
  job = {plan, continueBooking, phase: "armed", message: "Waiting for matching results."};
  schedule(job);
}

export async function startTimedBooking(journey, scheduleTime, prepare, continueBooking) {
  const opening = bookingTime(scheduleTime?.date, scheduleTime?.time);
  const plan = bookingPlan(journey, opening);
  if (opening == null || !plan) {
    throw new Error("Set a valid timer, journey date, station codes, train number, class, and quota.");
  }
  if (opening <= Date.now()) throw new Error("Choose a future date and time in IST.");
  if (!/\/nget\/(?:booking\/)?train-(?:search|list)\/?$/.test(location.pathname)) {
    throw new Error("Open the IRCTC search page or matching train results first.");
  }
  if (isTimedBookingActive()) throw new Error("Cancel the active custom booking timer before starting another.");
  plan.confirmedOnly = true;
  const current = {plan, continueBooking, phase: "preparing", message: "Filling and searching for the selected train."};
  job = current;
  try {
    if (isTrainResults(location.href)) {
      if (!matchesResults(plan)) throw new Error("Open results matching your selected journey or start from Train Search.");
    } else {
      const fields = await prepare(() => job === current && current.phase === "preparing");
      if (current.phase !== "preparing") return snapshot();
      if (!fields.includes("searchButtonClicked")) throw new Error("Train search did not start. Review the journey fields.");
    }
    current.phase = "armed";
    current.message = "Train " + plan.train + " (" + plan.code + ") armed for " + bookingTimeLabel(opening) + ".";
    schedule(current);
    return snapshot();
  } catch (error) {
    finish(current, "stopped", error.message);
    throw error;
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !timerMessages.includes(message?.type)) return;
  try {
    if (message.type === "TIMED_BOOKING_CANCEL" && isTimedBookingActive()) {
      finish(job, "stopped", "Booking attempt cancelled.");
    }
    respond(snapshot());
  } catch (error) {
    respond({success: false, error: error.message});
  }
});
