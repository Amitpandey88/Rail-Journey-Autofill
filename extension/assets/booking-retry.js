import {I as selectors} from "./constants-GZELFhFh.js";
import {isTrainResults, waitForStep} from "./booking-time.js";

const notices = '[role="alertdialog"], [role="dialog"], [role="alert"], .ui-dialog, .p-dialog, ' +
  '.ui-toast-message, .p-toast-message, .ui-growl-item-container, .toast, .toast-message, ' +
  '.ui-messages-error, .p-message-error';
const dialogs = '[role="alertdialog"], [role="dialog"], .ui-dialog, .p-dialog';
let searchPending = false;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const isVisible = (element) => element?.getClientRects().length &&
  getComputedStyle(element).visibility === "visible" && !element.closest('[hidden], [aria-hidden="true"]');

export function blockingDialog() {
  return [...document.querySelectorAll(dialogs)].find((node) => {
    if (!isVisible(node)) return false;
    const loading = /\b(?:loading|please wait|processing)\b/i.test(node.innerText);
    const action = [...node.querySelectorAll('button:not([disabled]), [role="button"]')]
      .some((button) => isVisible(button) && /^(ok|close|confirm|yes|no|continue|cancel)$/i.test(button.textContent.trim()));
    return !loading || action;
  });
}

export function retryNotices(refreshing = false) {
  const candidates = [];
  const results = [];
  for (const node of document.querySelectorAll(notices)) {
    // Some toast widgets put role="alert" on an inner element.
    const wrapper = node.closest(".ui-toast-message, .p-toast-message, .ui-growl-item-container, .toast") ?? node;
    if (!candidates.includes(wrapper)) candidates.push(wrapper);
  }
  for (const node of candidates) {
    if (!isVisible(node)) continue;
    const text = node.innerText.replace(/\s+/g, " ");
    const asksToRetry = /\bplease\s+retry\b|\b(?:try|retry|attempt)\b.{0,75}\b(?:again|later|after|in)\b/i.test(text);
    if (!asksToRetry) continue;
    const highLoad = /\b(?:high|heavy)\s+(?:(?:server|system)\s+)?(?:load|traffic)\b/i.test(text);
    const availability = refreshing && (
      /\b(?:could not|unable to|failed to)\s+(?:load|fetch|get|retrieve)\s+(?:seat\s+)?availability\b/i.test(text) ||
      /^(?:error[\s:.!-]*)?(?:please\s+)?(?:try\s+again|retry)(?:\s+later|\s+(?:in|after)\s+\d+\s*(?:seconds?|minutes?|hours?))?[.!]?(?:\s+(?:ok|close|dismiss))?$/i.test(text.trim())
    );
    if (!highLoad && !availability) continue;
    const wait = /\b(?:in|after)\s+(\d+)\s*(seconds?|minutes?|hours?)\b/i.exec(text);
    const units = {s: 1000, m: 60_000, h: 3_600_000};
    results.push({element: node, text: node.innerText, availability: !highLoad,
      wait: wait ? Number(wait[1]) * units[wait[2][0].toLowerCase()] : 0});
  }
  return results;
}

export function sameNotice(first, second) {
  return Boolean(first && second && first.element === second.element && first.text === second.text);
}

export function newestRetry(notices, previous) {
  return notices.filter((notice) => !previous.some((old) => sameNotice(notice, old)))
    .reduce((longest, notice) => !longest || notice.wait >= longest.wait ? notice : longest, null);
}

export function dismissRetryNotice(notice) {
  if (!isVisible(notice.element) || notice.text !== notice.element.innerText) return true;
  const dialog = notice.element.closest(dialogs);
  if (!dialog) return true;
  const closeIcon = ".ui-dialog-titlebar-close, .p-dialog-header-close";
  const buttons = [...dialog.querySelectorAll('button, a[role="button"], ' + closeIcon)];
  const dismiss = buttons.find((button) => isVisible(button) &&
    !button.matches('[disabled], [aria-disabled="true"]') &&
    /^(ok|close|dismiss)$/i.test((button.getAttribute("aria-label") || button.getAttribute("title") ||
      button.textContent || (button.matches(closeIcon) ? "Close" : "")).trim()));
  if (!dismiss) return false;
  dismiss.click();
  return true;
}

export function retryDelay(notice, count, refreshing = false) {
  const delays = refreshing ? [1500, 2000] : [5000, 10_000];
  return Math.max(delays[Math.min(count, delays.length) - 1], notice.wait);
}

export async function submitSearch(isActive = () => true, startedAt = performance.now()) {
  if (searchPending) throw new Error("A train search is already running.");
  const start = location.href;
  const fields = [selectors.FROM_STATION, selectors.TO_STATION, selectors.JOURNEY_DATE, selectors.QUOTA];
  const signature = () => JSON.stringify(fields.map((group) => {
    const field = [...document.querySelectorAll(group.join(","))].find(isVisible);
    return field?.value ?? field?.querySelector(".ui-dropdown-label, .p-dropdown-label")?.textContent ?? field?.textContent;
  }));
  const initial = signature();
  const getButton = () => [...document.querySelectorAll(selectors.SEARCH_BUTTON.join(","))].find((button) =>
    isVisible(button) && !button.matches('[disabled], [aria-disabled="true"]') &&
    /^search(?: trains)?$/i.test(button.textContent.trim()));
  const resultsReady = () => isTrainResults(location.href) &&
    [...document.querySelectorAll("app-train-avl-enq, [data-train-card]")].some(isVisible);
  const searchIsCurrent = () => location.href === start && signature() === initial;
  searchPending = true;
  try {
    await waitForStep(startedAt, 120);
    return await searchWithRetry({getButton, resultsReady, searchIsCurrent, isActive});
  } finally {
    searchPending = false;
  }
}

async function searchWithRetry({getButton, resultsReady, searchIsCurrent, isActive}) {
  const expires = Date.now() + 45_000;
  let handled = [];
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (!isActive()) return false;
    if (resultsReady()) return true;
    const button = getButton();
    if (!searchIsCurrent() || !button) throw new Error("Check the search form on IRCTC.");
    const blocking = blockingDialog();
    const existing = retryNotices();
    const blockingRetry = blocking && newestRetry(existing.filter(({element}) => blocking.contains(element)), handled);
    if (blocking && !blockingRetry) throw new Error("Review the IRCTC prompt before searching again.");
    if (!blocking) {
      handled = existing;
      button.click();
    }
    const stepExpires = Math.min(Date.now() + 20_000, expires);
    let notice = blockingRetry;
    while (isActive() && Date.now() < stepExpires) {
      if (resultsReady()) return true;
      notice = newestRetry(retryNotices(), handled);
      if (notice) break;
      if (blockingDialog()) {
        throw new Error("Review the IRCTC prompt before searching again.");
      }
      await delay(100);
    }
    if (!isActive()) return false;
    if (!notice) throw new Error("IRCTC did not return train results. Check the page before searching again.");
    const wait = retryDelay(notice, attempt + 1);
    if (attempt === 2 || Date.now() + wait >= expires) break;
    handled = retryNotices();
    await delay(wait);
    if (!isActive()) return false;
    if (resultsReady()) return true;
    if (!searchIsCurrent() || !dismissRetryNotice(notice)) {
      throw new Error("Check the IRCTC message and the current search form.");
    }
    await delay(100);
  }
  throw new Error("IRCTC is still reporting high load. Try again when the site is ready.");
}

