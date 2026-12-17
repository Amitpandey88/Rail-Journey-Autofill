import {classes, berthChoices, quotas, passenger, newJourney, newParty, emptyData,
  openingTime, vaultKey, newSalt, seal, unseal, genderOptions, foodOptions, paymentNames,
  storageKey, autoFillKey, siteAccess, accessKey, isBookingUrl, profilePayload} from "./model.mjs";
import {fillPage} from "./fill.mjs";
import {selectSavedTrain} from "./train.mjs";
import {selectPayment} from "./payment.mjs";
import {bookingTime, bookingTimeLabel} from "./booking-time.mjs";
import {readLegacyLogin, readLegacyProfiles} from "./legacy-profiles.mjs";

const el = (id) => document.getElementById(id);
const journeyForm = el("journey-form");
const partyForm = el("party-form");
const loginForm = el("login-form");
const classOptions = {"": "Choose on IRCTC", ...classes};

let record;
let key;
let data;
let journeyDraft = newJourney();
let partyDraft = newParty();
let busy = false;
let currentPage = "other";
let onIRCTC = false;

function status(message, isError = false) {
  const node = el("status");
  node.textContent = message;
  node.dataset.error = isError;
  node.hidden = !message;
}

function run(task) {
  return async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    status("");
    try {
      await task(event);
    } catch (error) {
      status(error.message || "Something went wrong. Try again.", true);
    } finally {
      busy = false;
    }
  };
}

async function save(nextData, nextKey = key, salt = record?.salt) {
  const nextRecord = nextKey ? await seal(nextData, nextKey, salt) :
    {version: 1, mode: "local", data: {...nextData, login: {username: "", password: ""}},
      legacyLogin: Boolean(record?.legacyLogin && nextData.login.username)};
  nextRecord.revision = crypto.randomUUID();
  await navigator.locks.request(storageKey, async () => {
    const stored = (await browser.storage.local.get(storageKey))[storageKey];
    if (stored?.revision !== record?.revision) {
      throw new Error("Profiles changed in another window. Reopen Rail Journey Autofill and try again.");
    }
    await browser.storage.local.set({[storageKey]: nextRecord});
  });
  record = nextRecord;
  key = nextKey;
  data = nextData;
}

function hydrate() {
  el("unlock").hidden = Boolean(data);
  el("workspace").hidden = !data;
  el("lock").hidden = !key;
  el("tab-access").hidden = !key || !onIRCTC || !el("auto-fill").checked;
  if (!data) {
    el("unlock-secret").focus();
    return;
  }
  loadJourney(data.journeyId);
  loadParty(data.partyId);
  el("vault-form").hidden = Boolean(key);
  loginForm.hidden = !key;
  loginForm.reset();
  loginForm.elements.password.type = "password";
  loginForm.elements.username.value = data.login.username;
  renderReady();
}

function options(select, entries, selected = "") {
  select.replaceChildren(...Object.entries(entries).map(([value, text]) => new Option(text, value)));
  select.value = selected;
}

function profileOptions(select, profiles, id, empty) {
  select.replaceChildren(new Option(empty, ""), ...profiles.map(({id, title}) => new Option(title, id)));
  select.value = id;
}

function loadJourney(id) {
  const saved = data.journeys.find((profile) => profile.id === id);
  journeyDraft = {...newJourney(), ...saved};
  profileOptions(el("journey-picker"), data.journeys, journeyDraft.id === id ? id : "", "New journey");
  for (const [name, value] of Object.entries(journeyDraft)) {
    if (name === "id") continue;
    const control = journeyForm.elements.namedItem(name);
    if (control.type === "checkbox") control.checked = value;
    else control.value = value ?? "";
  }
  el("delete-journey").hidden = !data.journeys.some((profile) => profile.id === journeyDraft.id);
}

function loadParty(id) {
  partyDraft = structuredClone(data.parties.find((profile) => profile.id === id) ?? newParty());
  profileOptions(el("party-picker"), data.parties, partyDraft.id === id ? id : "", "New group");
  partyForm.elements.title.value = partyDraft.title;
  el("delete-party").hidden = !data.parties.some((profile) => profile.id === partyDraft.id);
  renderPassengers();
}

function renderPassengers() {
  const entries = partyDraft.passengers.map((value, index) => {
    const row = document.createElement("fieldset");
    const legend = document.createElement("legend");
    const fields = document.createElement("div");
    legend.textContent = "Passenger " + (index + 1);
    fields.className = "grid";
    const definitions = [
      ["name", "Full name", {required: true, maxLength: 60}, null],
      ["age", "Age", {required: true, type: "number", min: 1, max: 125}, null],
      ["gender", "Gender", {}, genderOptions],
      ["berth", "Berth", {}, berthChoices],
      ["food", "Meal", {}, foodOptions]
    ];

    for (const [field, labelText, properties, choices] of definitions) {
      const label = document.createElement("label");
      const control = document.createElement(choices ? "select" : "input");
      label.append(labelText, control);
      Object.assign(control, properties);
      if (choices) options(control, choices, value[field]);
      else control.value = value[field];
      if (field === "name") label.className = "span";
      control.addEventListener("input", () => { value[field] = control.value; });
      fields.append(label);
    }

    if (partyDraft.passengers.length > 1) {
      const remove = document.createElement("button");
      remove.className = "danger";
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove passenger " + (index + 1));
      remove.addEventListener("click", () => {
        partyDraft.passengers.splice(index, 1);
        renderPassengers();
      });
      fields.append(remove);
    }
    row.append(legend, fields);
    return row;
  });
  el("passengers").replaceChildren(...entries);
  el("add-passenger").disabled = entries.length >= 6;
}

function profiles() {
  return {
    journey: data.journeys.find((profile) => profile.id === data.journeyId),
    party: data.parties.find((profile) => profile.id === data.partyId)
  };
}

function showClock() {
  if (!data) return;
  const profile = profiles().journey ?? {};
  const {start, hour, dated} = openingTime(profile);
  const seconds = Math.max(0, Math.ceil((start - Date.now()) / 1000));
  const weekday = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short"
  }).format(start);
  el("clock-label").textContent = hour + " IST · " + weekday + (dated ? "" : " · Next window");
  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  el("clock-time").textContent = seconds === 0 ? "Opened" : hours + ":" + minutes + ":" + remainder;
}

function renderTrip(journey) {
  el("trip-preview").hidden = !journey;
  if (!journey) return;

  for (const [id, value] of [["trip-from", journey.from], ["trip-to", journey.to]]) {
    el(id).textContent = value || "Not set";
    el(id).title = value || "";
  }
  const date = new Date(journey.date + "T00:00:00Z");
  const dateLabel = Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
  }).format(date);
  const meta = [dateLabel, journey.train, classes[journey.travelClass], quotas[journey.quota]]
    .filter(Boolean).join(" · ");
  el("trip-meta").textContent = meta;
  el("trip-meta").hidden = !meta;
}

function renderReady() {
  profileOptions(el("ready-journey"), data.journeys, data.journeyId, "No journey selected");
  profileOptions(el("ready-party"), data.parties, data.partyId, "No group selected");
  const shortcuts = el("quick-journeys");
  shortcuts.hidden = data.journeys.length < 2;
  shortcuts.replaceChildren(...data.journeys.slice(0, 3).map((profile) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = profile.title;
    button.setAttribute("aria-pressed", String(profile.id === data.journeyId));
    button.addEventListener("click", run(async () => {
      await save({...data, journeyId: profile.id});
      renderReady();
      shortcuts.querySelector('[aria-pressed="true"]')?.focus();
    }));
    return button;
  }));
  const {journey, party} = profiles();
  renderTrip(journey);
  const pageLabels = {search: "Train search", results: "Train results", login: "IRCTC sign-in",
    payment: "Payment"};
  el("page-label").textContent = pageLabels[currentPage] || (onIRCTC ? "IRCTC" : "Outside IRCTC");
  el("page-label").dataset.connected = String(onIRCTC);
  el("site-help").hidden = onIRCTC;
  const canSearch = currentPage === "search";
  const hasTrip = Boolean(journey?.from && journey?.to && journey?.date);
  const canStart = canSearch && hasTrip && Boolean(journey.train && journey.travelClass);
  const canContinue = currentPage === "results" && Boolean(journey?.train && journey.date && journey.travelClass);
  el("fill").textContent = canSearch ? "Fill search fields only" :
    currentPage === "results" ? "Find my saved train" : currentPage === "login" ?
      "Fill IRCTC sign-in" : "Fill this IRCTC page";
  el("fill").classList.toggle("primary", (!canSearch || !hasTrip) && !canContinue);
  el("fill").hidden = currentPage === "payment";
  el("fill-login").hidden = !onIRCTC || currentPage === "login" || !data.login.username || !data.login.password;
  const hasFillData = currentPage === "results" ? Boolean(journey?.train) : currentPage === "login" ?
    Boolean(data.login.username && data.login.password) : Boolean(journey || party || data.login.username || data.login.password);
  el("fill").disabled = !onIRCTC || !hasFillData;
  el("payment").hidden = currentPage !== "payment";
  el("payment").disabled = !journey?.payment;
  el("payment").classList.toggle("primary", currentPage === "payment" && journey?.payment !== "upi");
  el("open-upi").hidden = currentPage !== "payment" || journey?.payment !== "upi";
  el("open-train").hidden = currentPage !== "results";
  el("open-train").disabled = !canContinue;
  el("open-train").classList.toggle("primary", canContinue);
  el("booking-timer").hidden = !(canStart || canContinue);
  el("start-booking").hidden = !canSearch;
  el("start-booking").disabled = !canStart;
  el("start-help").hidden = !canSearch;
  el("start-help").textContent = !canStart ? "Save stations, a date, class, and a train number in Journeys." :
    party ? "Uses your saved train, passengers and payment preference. Complete any verification on IRCTC." :
      "Enter passenger details on IRCTC when the form opens.";
  el("search").hidden = !canSearch;
  el("search").disabled = !hasTrip;
  el("search").classList.toggle("primary", hasTrip && !canStart);
  el("arm-control").hidden = !canSearch || Boolean(key) || !party || !hasTrip;
  if (el("arm-control").hidden) el("arm-passengers").checked = false;
  showClock();
  renderCopy(journey, party);
}

function renderCopy(journey, party) {
  const fields = [];
  if (journey) {
    fields.push(["From station", journey.from], ["To station", journey.to],
      ["Travel date", journey.date], ["Train number", journey.train],
      ["Class", classes[journey.travelClass]], ["Quota", quotas[journey.quota]],
      ["Boarding station", journey.boarding], ["Coach", journey.coach], ["Mobile", journey.mobile],
      ["Travel insurance", {yes: "Yes", no: "No"}[journey.insurance]],
      ["Payment preference", paymentNames[journey.payment]], ["GSTIN", journey.gst],
      ["GST business name", journey.gstName], ["GST business address", journey.gstAddress]);
    if (journey.confirmed) fields.push(["Booking preference", "Confirmed berths only"]);
    if (journey.autoUpgrade) fields.push(["Class upgrade", "Consider for automatic upgrade"]);
  }
  for (const [index, person] of (party?.passengers ?? []).entries()) {
    const label = "Passenger " + (index + 1) + " · ";
    fields.push([label + "Name", person.name], [label + "Age", person.age],
      [label + "Gender", person.gender && genderOptions[person.gender]],
      [label + "Berth", person.berth && berthChoices[person.berth]],
      [label + "Meal", person.food && foodOptions[person.food]]);
  }
  const rows = fields.filter(([, value]) => value).map(([label, value]) => {
    const row = document.createElement("div");
    const description = document.createElement("span");
    const caption = document.createElement("small");
    const copy = document.createElement("button");
    row.className = "copy-entry";
    caption.textContent = label;
    description.append(caption, value);
    copy.type = "button";
    copy.textContent = "Copy";
    copy.setAttribute("aria-label", "Copy " + label);
    copy.addEventListener("click", run(async () => {
      await navigator.clipboard.writeText(value);
      status("Copied " + label.toLowerCase() + ".");
    }));
    row.append(description, copy);
    return row;
  });
  el("copy-panel").hidden = !rows.length;
  el("copy-fields").replaceChildren(...rows);
}

function switchView(view) {
  for (const button of document.querySelectorAll("nav button")) {
    const selected = button.dataset.view === view;
    button.setAttribute("aria-pressed", String(selected));
    el(button.dataset.view).hidden = !selected;
  }
  window.scrollTo(0, 0);
}

function upsert(profiles, profile) {
  const old = profiles.some(({id}) => id === profile.id);
  return old ? profiles.map((entry) => entry.id === profile.id ? profile : entry) :
    [...profiles, profile];
}

options(journeyForm.elements.travelClass, classOptions);
options(journeyForm.elements.quota, quotas, "TQ");
for (const button of document.querySelectorAll("nav button")) {
  button.addEventListener("click", () => {
    status("");
    switchView(button.dataset.view);
  });
}

for (const [picker, add, load] of [
  [el("journey-picker"), document.querySelector('[data-new="journey"]'), loadJourney],
  [el("party-picker"), document.querySelector('[data-new="party"]'), loadParty]
]) {
  picker.addEventListener("change", () => load(picker.value));
  add.addEventListener("click", () => load(""));
}

for (const [select, field] of [[el("ready-journey"), "journeyId"], [el("ready-party"), "partyId"]]) {
  select.addEventListener("change", run(async () => {
    try {
      await save({...data, [field]: select.value});
    } finally {
      renderReady();
    }
  }));
}

journeyForm.addEventListener("submit", run(async () => {
  const fields = Object.fromEntries([...new FormData(journeyForm)].map(([name, value]) => [name, value.trim()]));
  if (!fields.title) throw new Error("Enter a profile name.");
  const journey = {...journeyDraft, ...fields, gst: fields.gst.toUpperCase(),
    confirmed: journeyForm.elements.confirmed.checked, autoUpgrade: journeyForm.elements.autoUpgrade.checked};
  await save({...data, journeyId: journey.id, journeys: upsert(data.journeys, journey)});
  loadJourney(journey.id);
  renderReady();
  status("Journey saved.");
}));

partyForm.addEventListener("submit", run(async () => {
  const title = partyForm.elements.title.value.trim();
  if (!title || partyDraft.passengers.some((person) => !person.name.trim())) {
    throw new Error("Enter a group name and a name for each passenger.");
  }
  const party = {...partyDraft, title, passengers: partyDraft.passengers.map((person) =>
    ({...person, name: person.name.trim()}))};
  await save({...data, partyId: party.id, parties: upsert(data.parties, party)});
  loadParty(party.id);
  renderReady();
  status("Passenger group saved.");
}));

el("add-passenger").addEventListener("click", () => {
  if (partyDraft.passengers.length === 6) return;
  partyDraft.passengers.push(passenger());
  renderPassengers();
  el("passengers").lastElementChild.querySelector("input").focus();
});

for (const [button, collection, selectedId, draft, load] of [
  [el("delete-journey"), "journeys", "journeyId", () => journeyDraft, loadJourney],
  [el("delete-party"), "parties", "partyId", () => partyDraft, loadParty]
]) {
  button.addEventListener("click", run(async () => {
    if (!window.confirm("Delete this saved profile?")) return;
    const {id} = draft();
    const remaining = data[collection].filter((entry) => entry.id !== id);
    const active = data[selectedId] === id ? remaining[0]?.id ?? "" : data[selectedId];
    await save({...data, [collection]: remaining, [selectedId]: active});
    load(active);
    renderReady();
    status("Profile deleted.");
  }));
}

el("vault-form").addEventListener("submit", run(async (event) => {
  const form = event.currentTarget;
  const {secret, confirmSecret} = form.elements;
  if (secret.value !== confirmSecret.value) throw new Error("The passphrases differ.");
  const salt = newSalt();
  await save(data, await vaultKey(secret.value, salt), salt);
  form.reset();
  hydrate();
  status("Profile encryption is on.");
}));

el("unlock-form").addEventListener("submit", run(async (event) => {
  const form = event.currentTarget;
  try {
    const candidate = await vaultKey(el("unlock-secret").value, record.salt);
    data = await unseal(record, candidate);
    key = candidate;
  } catch {
    throw new Error("Could not unlock profiles. Check your passphrase.");
  }
  form.reset();
  hydrate();
}));

el("lock").addEventListener("click", run(async () => {
  const values = await browser.storage.session.get(null);
  await browser.storage.session.remove(Object.keys(values).filter((name) =>
    name.startsWith(accessKey("")) || name.startsWith("booking-flow:")));
  window.location.reload();
}));

el("show-password").addEventListener("change", (event) => {
  loginForm.elements.password.type = event.target.checked ? "text" : "password";
});

el("auto-fill").addEventListener("change", run(async () => {
  const control = el("auto-fill");
  control.disabled = true;
  try {
    const enabled = control.checked;
    if (enabled && !await browser.permissions.contains(siteAccess)) {
      throw new Error("Allow access to both IRCTC sites in Firefox’s add-on permissions.");
    }
    await browser.storage.local.set({[autoFillKey]: enabled});
    if (enabled && onIRCTC) {
      const {tab} = await readBookingTab();
      await browser.scripting.executeScript({target: {tabId: tab.id}, files: ["watch.js"]});
    }
    status(enabled ? "Autofill is on for IRCTC." : "Autofill on page open is off.");
  } finally {
    control.checked = Boolean((await browser.storage.local.get(autoFillKey))[autoFillKey]) &&
      await browser.permissions.contains(siteAccess);
    el("tab-access").hidden = !control.checked || !key || !onIRCTC;
    control.disabled = false;
  }
}));

el("enable-tab").addEventListener("click", run(async () => {
  const {tab, url} = await readBookingTab();
  if (!key || !el("auto-fill").checked) throw new Error("Unlock profiles and enable autofill first.");
  const payload = {...profilePayload(data, "fill"), login: data.login};
  await browser.storage.session.set({[accessKey(tab.id)]: {origin: url.origin, revision: record.revision,
    expiresAt: Date.now() + 10 * 60_000, payload}});
  status("Autofill is ready in this tab for 10 minutes. Use Fill this IRCTC page for an already open form.");
}));

loginForm.addEventListener("submit", run(async () => {
  if (!key) throw new Error("Enable encryption to save a login.");
  const username = loginForm.elements.username.value.trim();
  const password = loginForm.elements.password.value || data.login.password;
  if (!username || !password) throw new Error("Enter a username and password.");
  await save({...data, login: {username, password}});
  loginForm.elements.password.value = "";
  renderReady();
  status("Encrypted login saved.");
}));

el("clear-login").addEventListener("click", run(async () => {
  await save({...data, login: {username: "", password: ""}});
  loginForm.reset();
  renderReady();
  status("Saved login cleared.");
}));

async function readBookingTab() {
  const [tab] = await browser.tabs.query({active: true, currentWindow: true});
  const url = new URL(tab?.url || "about:blank");
  if (!isBookingUrl(url)) {
    throw new Error("Open an IRCTC booking or sign-in page first.");
  }
  return {tab, url};
}

function scheduledTime(enabled) {
  if (!enabled || !el("schedule-booking").checked) return null;
  const refreshAt = bookingTime(el("booking-date").value, el("booking-time").value);
  if (!refreshAt || refreshAt <= Date.now()) {
    throw new Error("Choose a future booking date and time in IST.");
  }
  return refreshAt;
}

function queueBooking({tab, url, journey, payload, login, full, refreshAt}) {
  const entry = {origin: url.origin, expiresAt: Math.max(Date.now(), refreshAt ?? 0) + 10 * 60_000,
    stage: full ? "train" : "passengers", full, journey, className: classes[journey.travelClass],
    payload, login: full ? login : null, refreshAt};
  return browser.storage.session.set({["booking-flow:" + tab.id]: entry});
}

async function ensurePageTools(tabId) {
  await browser.scripting.executeScript({target: {tabId}, files: ["page-tools.js", "watch.js"]});
}

async function fillCurrentPage(action) {
  const {tab, url} = await readBookingTab();
  if (currentPage === "search") status("Looking up stations on IRCTC…");
  const {journey, party} = profiles();
  if (action === "start" && (!journey?.train || !journey.travelClass)) {
    throw new Error("Save a train number and class first.");
  }
  const refreshAt = scheduledTime(["open", "start"].includes(action));
  const queueKey = "booking-flow:" + tab.id;
  await ensurePageTools(tab.id);
  if (currentPage === "results" && ["fill", "open"].includes(action)) {
    if (action === "open") {
      await queueBooking({tab, url, journey, full: true, refreshAt, login: data.login,
        payload: party ? profilePayload(data, "passengers") : null});
      await browser.tabs.sendMessage(tab.id, {type: "booking-rescan"});
      status(refreshAt ? "Class refresh scheduled for " + bookingTimeLabel(refreshAt) : "Checking the saved train.");
    } else {
      const [frame] = await browser.scripting.executeScript({target: {tabId: tab.id},
        func: selectSavedTrain, args: [{journey, open: false}]});
      status(frame?.result?.message ?? "Train results have changed. Reopen Rail Journey Autofill.");
    }
    return;
  }
  const startBooking = action === "start";
  const searching = startBooking || action === "search";
  const autoPassengers = party && (startBooking || (searching && !key && el("arm-passengers").checked));
  const payload = {...profilePayload(data, searching ? "search" : action), login: data.login};
  if (action === "login") payload.openLogin = true;
  const noticeKey = "booking-notice:" + tab.id;
  const arm = startBooking || autoPassengers;
  if (searching) {
    await browser.storage.session.remove([queueKey, noticeKey]);
    if (arm) {
      await queueBooking({tab, url, journey, full: startBooking, refreshAt, login: data.login,
        payload: autoPassengers ? {...payload, login: {}, action: "passengers"} : null});
    }
  }
  let result;
  try {
    const [frame] = await browser.scripting.executeScript({
      target: {tabId: tab.id}, func: fillPage, args: [payload]
    });
    result = frame?.result;
  } finally {
    if (arm && result && !result.searched) await browser.storage.session.remove(queueKey);
  }
  if (!result) throw new Error("The tab changed before the page could be filled.");
  const lines = result.filled.length ?
    ["Filled " + result.filled.length + (result.filled.length === 1 ? " field." : " fields.")] : [];
  if (result.skipped.length) lines.push("Review " + result.skipped.join(", ") + ".");
  if (startBooking && result.searched) lines.push(refreshAt ?
    "Class refresh scheduled for " + bookingTimeLabel(refreshAt) :
    "Searching for the saved train, class, and date.");
  else if (result.message) lines.push(result.message);
  status(lines.join(" ") || "No matching fields were filled.", Boolean(result.skipped.length));
}

el("fill").addEventListener("click", run(() => fillCurrentPage("fill")));
el("fill-login").addEventListener("click", run(() => fillCurrentPage("login")));
el("search").addEventListener("click", run(() => fillCurrentPage("search")));
el("start-booking").addEventListener("click", run(() => fillCurrentPage("start")));
el("open-train").addEventListener("click", run(() => fillCurrentPage("open")));
async function preparePayment(openUpi) {
  const {tab} = await readBookingTab();
  await ensurePageTools(tab.id);
  const [frame] = await browser.scripting.executeScript({target: {tabId: tab.id},
    func: selectPayment, args: [{mode: profiles().journey?.payment, openUpi}]});
  status(frame?.result?.message ?? "Open the IRCTC payment page.", !frame?.result?.filled.length);
}
el("payment").addEventListener("click", run(() => preparePayment(false)));
el("open-upi").addEventListener("click", run(() => preparePayment(true)));

el("cancel-booking").addEventListener("click", run(async () => {
  const {tab} = await readBookingTab();
  await navigator.locks.request("booking-flow:" + tab.id, async () => {
    await browser.storage.session.remove(["booking-flow:" + tab.id, "booking-notice:" + tab.id]);
  });
  await browser.tabs.sendMessage(tab.id, {type: "booking-cancel"}).catch(() => {});
  status("Booking timer cancelled.");
}));

async function updateTimerButton() {
  const page = await readBookingTab().catch(() => null);
  const queueKey = "booking-flow:" + page?.tab.id;
  const entry = page && (await browser.storage.session.get(queueKey))[queueKey];
  el("cancel-booking").hidden = !(entry?.refreshAt && entry.origin === page.url.origin && entry.refreshAt > Date.now());
}
browser.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && Object.keys(changes).some((name) => name.startsWith("booking-flow:"))) {
    void updateTimerButton().catch(() => {});
  }
});

try {
  record = await navigator.locks.request(storageKey, async () => {
    const saved = (await browser.storage.local.get(storageKey))[storageKey];
    if (saved) return saved;
    const imported = await readLegacyProfiles();
    if (!imported) return;
    await browser.storage.local.set({[storageKey]: imported});
    return imported;
  });
  if (record && record.version !== 1) throw new Error("This profile format requires a newer version of Rail Journey Autofill.");
  data = record?.mode === "vault" ? null : record?.data ?? emptyData();
  if (data && record?.legacyLogin) {
    const existing = await readLegacyLogin();
    if (existing) data = {...data, login: existing};
  }
  const page = await readBookingTab().catch(() => null);
  onIRCTC = Boolean(page);
  el("auto-fill").checked = Boolean((await browser.storage.local.get(autoFillKey))[autoFillKey]) &&
    await browser.permissions.contains(siteAccess);
  const pathname = page?.url.pathname.replace(/\/$/, "");
  if (pathname?.endsWith("/train-search")) currentPage = "search";
  if (pathname?.endsWith("/train-list")) currentPage = "results";
  if (page) {
    const [frame] = await browser.scripting.executeScript({target: {tabId: page.tab.id}, func: () => {
      const visible = (selector) => [...document.querySelectorAll(selector)].some((node) =>
        node.getClientRects().length && getComputedStyle(node).visibility === "visible" &&
        !node.closest('[aria-hidden="true"]'));
      if (visible('input:is(#userId, [formcontrolname="userId"], [name="userid" i], [placeholder="User Name" i], [placeholder="Username" i], [autocomplete="username"])') &&
          visible('input[type="password"]:is(#pwd, [formcontrolname="password"], [placeholder="Password" i], [autocomplete="current-password"])')) return "login";
      if (visible(".bank-type")) return "payment";
    }}).catch(() => []);
    if (frame?.result) currentPage = frame.result;
  }
  el("booking-date").value = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata",
    year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
  hydrate();
  await updateTimerButton();
  if (page && currentPage !== "search") {
    const noticeKey = "booking-notice:" + page.tab.id;
    const { [noticeKey]: notice } = await browser.storage.session.get(noticeKey);
    if (notice?.origin === page.url.origin && notice.expiresAt > Date.now()) status(notice.message);
  }
  window.setInterval(showClock, 1000);
} catch (error) {
  status(error.message, true);
}
