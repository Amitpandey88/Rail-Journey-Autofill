import {readAutofill as isAutoFillEnabled} from "./plan-CWxgKyYH.js";
import {i as isIrctcPage} from "./constants-GZELFhFh.js";
import {readProfile, saveProfile} from "./profile-vault.js";

const draftMessage = "AUTOFILL_NOW";
const loginMessage = "FILL_IRCTC_LOGIN";
const timerMessages = ["TIMED_BOOKING_CANCEL", "TIMED_BOOKING_STATUS"];
const missingReceiver = (error) => /receiving end does not exist|could not establish connection/i.test(error.message);

async function sendPageMessage(tab, message) {
  if (tab?.id == null || !isIrctcPage(tab.url)) throw new Error("Open an IRCTC booking page first.");
  const send = () => chrome.tabs.sendMessage(tab.id, message, {frameId: 0});

  try {
    return await send();
  } catch (error) {
    if (!missingReceiver(error)) throw error;
  }

  const current = await chrome.tabs.get(tab.id);
  if (!isIrctcPage(current.url) || current.url !== tab.url) {
    throw new Error("The IRCTC tab changed. Open Autofill again.");
  }
  const files = chrome.runtime.getManifest().content_scripts[0].js;
  await chrome.scripting.executeScript({target: {tabId: tab.id}, files});
  for (let attempt = 0; attempt < 16; attempt++) {
    try {
      return await send();
    } catch (error) {
      if (!missingReceiver(error)) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Refresh the IRCTC tab and try Autofill again.");
}

function sendAutofill(tab, payload, schedule) {
  if (!payload?.journeyDetails) throw new Error("Save a journey before using Autofill.");
  return sendPageMessage(tab, {type: draftMessage, payload, schedule});
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const popup = sender.url?.split(/[?#]/, 1)[0];
  if (sender.id === chrome.runtime.id && sender.frameId === 0 && isIrctcPage(sender.url) &&
      message?.type === "READ_SAVED_LOGIN") {
    (async () => {
      if (!await isAutoFillEnabled()) return {};
      const {data} = await readProfile();
      const {irctcUsername, irctcPassword} = data?.preferences ?? {};
      return {irctcUsername, irctcPassword};
    })().then((preferences) => respond({success: true, preferences}),
      () => respond({success: false, error: "Saved login is unavailable."}));
    return true;
  }
  if (sender.id !== chrome.runtime.id || popup !== chrome.runtime.getURL("popup.html") ||
      ![draftMessage, loginMessage, "GET_TAB_INFO", "READ_BOOKING_PROFILE", "SAVE_BOOKING_PROFILE", ...timerMessages]
        .includes(message?.type)) return;

  (async () => {
    if (message.type === "READ_BOOKING_PROFILE") return {success: true, ...await readProfile()};
    if (message.type === "SAVE_BOOKING_PROFILE") {
      await saveProfile(message.data);
      return {success: true};
    }
    const tab = sender.tab ?? (await chrome.tabs.query({active: true, currentWindow: true}))[0];
    if (message.type === "GET_TAB_INFO") return {isIRCTC: isIrctcPage(tab?.url), url: tab?.url ?? ""};
    if (timerMessages.includes(message.type)) return sendPageMessage(tab, {type: message.type});
    if (message.type === loginMessage) return sendPageMessage(tab, {type: loginMessage, preferences: message.preferences});
    return sendAutofill(tab, message.payload ?? (await readProfile()).data, message.schedule);
  })().then(respond, (error) => respond({success: false, error: error.message}));
  return true;
});

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== "complete" || !isIrctcPage(tab.url) || !await isAutoFillEnabled()) return;
  const {data: payload} = await readProfile().catch(() => ({data: null}));
  if (!payload?.journeyDetails) return;
  setTimeout(async () => {
    try {
      const current = await chrome.tabs.get(tabId);
      if (current.url === tab.url && await isAutoFillEnabled()) await sendAutofill(current, payload);
    } catch (error) {
      console.warn("[Rail Journey Autofill] Page-load autofill failed:", error.message);
    }
  }, 1500);
});
