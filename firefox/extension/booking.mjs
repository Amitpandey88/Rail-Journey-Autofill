import {fillPage} from "./fill.mjs";
import {selectSavedTrain} from "./train.mjs";
import {selectPayment} from "./payment.mjs";
import {continueForm} from "./steps.mjs";
import {accessKey, autoFillKey, isBookingUrl, profilePayload, storageKey} from "./model.mjs";

const queueKey = (tabId) => "booking-flow:" + tabId;
const noticeKey = (tabId) => "booking-notice:" + tabId;

browser.tabs.onRemoved.addListener((tabId) => {
  void browser.storage.session.remove([queueKey(tabId), noticeKey(tabId), accessKey(tabId)]);
});

browser.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (!change.url && change.status !== "complete") return;
  const address = change.url ?? tab.url;
  if (address) {
    const url = new URL(address);
    if (!isBookingUrl(url)) {
      void browser.storage.session.remove([queueKey(tabId), accessKey(tabId)]);
    }
  }
});

browser.runtime.onMessage.addListener((message, sender) => {
  if (!["irctc-form-ready", "open-form-kit"].includes(message?.type) || sender.frameId !== 0 ||
      sender.tab?.id == null || !sender.url || !isBookingUrl(new URL(sender.url))) return;
  if (message.type === "open-form-kit") return browser.action.openPopup({windowId: sender.tab.windowId});
  return fillNewForm(message.stage, sender);
});

async function fillNewForm(stage, sender) {
  if (!["login", "prompt", "journey", "results", "passengers", "review", "payment"].includes(stage)) return;
  const tabId = sender.tab.id;
  const url = new URL(sender.url);
  const target = sender.documentId ? {tabId, documentIds: [sender.documentId]} : {tabId, frameIds: [0]};
  const booking = stage !== "journey" && await continueBooking(tabId, url, stage, target);
  if (booking) return booking;
  if (stage === "review" || stage === "prompt") return;
  const stored = await browser.storage.local.get([autoFillKey, storageKey]);
  if (!stored[autoFillKey]) return;
  await navigator.locks.request("form-ready:" + tabId, async () => {
    const key = accessKey(tabId);
    const entry = (await browser.storage.session.get(key))[key];
    const valid = entry && entry.origin === url.origin && entry.expiresAt > Date.now() &&
      entry.revision === stored[storageKey]?.revision;
    if (entry && !valid) await browser.storage.session.remove(key);
    const data = stored[storageKey]?.mode === "local" ? stored[storageKey].data : null;
    const payload = valid ? entry.payload : data && profilePayload(data, "fill");
    if (!payload) return;
    let result;
    if (stage === "login") {
      if (!valid || !payload.login?.username || !payload.login?.password) return;
      await browser.scripting.executeScript({target, files: ["page-tools.js"]});
      [result] = await browser.scripting.executeScript({target, func: fillPage,
        args: [{...payload, action: "login", preserve: true}]});
      if (result?.result?.filled.includes("password")) {
        await browser.storage.session.set({[key]: {...entry, payload: {...payload, login: {}}}});
      }
    } else if (stage === "payment") {
      if (!payload.journey?.payment) return;
      await browser.scripting.executeScript({target, files: ["page-tools.js"]});
      [result] = await browser.scripting.executeScript({target, func: selectPayment, args: [{mode: payload.journey.payment}]});
    } else if (stage === "results") {
      if (!payload.journey?.train) return;
      [result] = await browser.scripting.executeScript({target, func: selectSavedTrain,
        args: [{journey: payload.journey, open: false}]});
    } else {
      await browser.scripting.executeScript({target, files: ["page-tools.js"]});
      [result] = await browser.scripting.executeScript({target, func: fillPage,
        args: [{...payload, login: {}, action: stage, preserve: true}]});
    }
    if (result?.result?.message && (stage === "results" || result.result.filled?.length)) {
      await browser.storage.session.set({[noticeKey(tabId)]: {origin: url.origin,
        expiresAt: Date.now() + 10 * 60_000, message: result.result.message}});
    }
  });
}

async function continueBooking(tabId, url, stage, target) {
  const id = queueKey(tabId);
  return navigator.locks.request(id, async () => {
    const entry = (await browser.storage.session.get(id))[id];
    if (!entry) return;
    if (entry.expiresAt <= Date.now() || entry.origin !== url.origin || !isBookingUrl(url)) {
      await browser.storage.session.remove([id, noticeKey(tabId)]);
      return false;
    }
    const notice = (message) => browser.storage.session.set({
      [noticeKey(tabId)]: {origin: entry.origin, expiresAt: entry.expiresAt, message}
    });
    if (stage === "prompt") {
      await notice("Review the confirmation shown by IRCTC and continue on the site.");
      return true;
    }
    const update = (changes) => browser.storage.session.set({[id]: {...entry, ...changes}});
    const execute = async (func, args) => {
      await browser.scripting.executeScript({target, files: ["page-tools.js"]});
      const execution = browser.scripting.executeScript({target, func, args});
      if (func !== continueForm) return (await execution)[0]?.result;
      // A manual click can unload the frame while Firefox is waiting for an injected promise.
      let timer;
      try {
        const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve([]), 4000); });
        return (await Promise.race([execution, timeout]))[0]?.result;
      } finally {
        clearTimeout(timer);
      }
    };

    if (stage === "login") {
      if (!entry.full) return false;
      const changes = {login: null};
      if (entry.stage === "passengers" && !entry.retriedSignIn) {
        Object.assign(changes, {stage: "train", retriedSignIn: true});
      }
      await update(changes);
      if (entry.login?.username && entry.login?.password && !entry.retriedSignIn) {
        await execute(fillPage, [{login: entry.login, action: "login", preserve: true}]).catch(() => {});
      }
      await notice("Complete sign-in on IRCTC. The active booking will resume when the form opens.");
      return true;
    }

    try {
      if (stage === "results" && entry.stage === "train") {
        if (entry.refreshAt > Date.now()) {
          await notice("Waiting for the scheduled class refresh (IST).");
          return {refreshAt: entry.refreshAt};
        }
        const result = await execute(selectSavedTrain, [{journey: entry.journey, className: entry.className,
          open: true, refresh: Boolean(entry.refreshAt)}]);
        if (result?.status === "opened") await update({stage: "passengers", refreshAt: null});
        if (result?.message) await notice(result.message);
        return true;
      }

      if (stage === "passengers" && (entry.stage === "passengers" || (entry.full && entry.stage === "train"))) {
        const startedAt = performance.now();
        const result = entry.payload && await execute(fillPage, [entry.payload]);
        if (!entry.full) {
          await browser.storage.session.remove(id);
        } else if (result?.filled.length || !entry.payload) {
          const upiReady = Boolean(result?.filled.includes("payment preference") && !result.skipped.length);
          await update({stage: "review", payload: null, login: null, refreshAt: null, upiReady});
        }
        if (!result?.filled.length || result.skipped.length) {
          const issues = result?.skipped.length ? " Review " + result.skipped.join(", ") + "." : "";
          await notice("Complete the passenger form on IRCTC." + issues);
          return Boolean(entry.payload);
        }
        const next = entry.full ? await execute(continueForm, ["passengers", performance.now() - startedAt]) : null;
        await notice(next?.message ?? "Passenger details filled. Continue on IRCTC.");
        return true;
      }

      if (entry.full && stage === "review" && entry.stage === "review") {
        const result = await execute(continueForm, ["review"]);
        if (result?.advanced) await update({stage: "payment", payload: null});
        if (result?.message) await notice(result.message);
        return true;
      }

      if (entry.full && stage === "payment" && ["review", "payment"].includes(entry.stage)) {
        await browser.storage.session.remove(id);
        const mode = entry.journey?.payment;
        if (!mode) return false;
        const result = await execute(selectPayment, [{mode, openUpi: mode === "upi" && entry.upiReady}]);
        if (result?.message) await notice(result.message);
        return true;
      }
    } catch {
      await notice("IRCTC changed pages. Reopen Rail Journey Autofill if you need to resume from this step.");
      return true;
    }
    return false;
  });
}
