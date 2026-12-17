export async function fillPage({journey, passengers = [], login = {}, classes, quotas,
  berthChoices, genderOptions, foodOptions, action = "fill", preserve = false, openLogin = false}) {
  const startedAt = performance.now();
  const page = globalThis.railJourneyPage;
  const result = {filled: [], skipped: [], message: "", searched: false};
  if (location.protocol !== "https:" ||
      !["www.irctc.co.in", "irctc.co.in"].includes(location.host) ||
      !location.pathname.startsWith("/nget/")) {
    result.message = "Open an IRCTC booking or sign-in page first.";
    return result;
  }

  const selectors = {
    from: 'p-autocomplete[formcontrolname="origin"] input, #origin input, input[aria-label^="Enter From station" i], input[formcontrolname="fromStation"], input[placeholder="From" i]',
    to: 'p-autocomplete[formcontrolname="destination"] input, #destination input, input[aria-label^="Enter To station" i], input[formcontrolname="toStation"], input[placeholder="To" i]',
    date: '[formcontrolname="journeyDate"] input, #jDate input, input[formcontrolname="journeyDate"], input[aria-label*="journey date" i]',
    train: 'input[formcontrolname="trainNo"], input[formcontrolname="trainNumber"]',
    travelClass: '[formcontrolname="journeyClass"], p-dropdown#journeyClass',
    quota: '[formcontrolname="journeyQuota"], p-dropdown#journeyQuota, select[formcontrolname="quota"], select[aria-label*="quota" i]',
    name: 'p-autocomplete[formcontrolname="passengerName"] input, input[formcontrolname="passengerName"], input[placeholder="Name"]',
    age: 'input[formcontrolname="passengerAge"], input[placeholder="Age"]',
    gender: '[formcontrolname="passengerGender"]',
    berth: '[formcontrolname="passengerBerthChoice"]',
    food: '[formcontrolname="passengerFoodChoice"]',
    noFood: 'input[type="checkbox"][formcontrolname="noFood"], input[type="checkbox"][name="noFood"], input#noFood[type="checkbox"]',
    username: 'input[formcontrolname="userId"], input#userId, input[name="userid" i], input[placeholder="User Name" i], input[placeholder="Username" i], input[autocomplete="username"], input[formcontrolname="username"], input[placeholder*="user id" i], input[aria-label*="user name" i]',
    password: 'input[type="password"]:is([formcontrolname="password"], #pwd, [placeholder="Password" i], [autocomplete="current-password"])',
    mobile: 'input[formcontrolname="mobileNumber"], input#mobileNumber, input[formcontrolname="mobileNo"], input[id*="mobile" i]',
    coach: 'input[formcontrolname="coachId"], input#coachId, input[placeholder*="coach" i]',
    boarding: '[formcontrolname="boardingStation"], [formcontrolname="boardingPoint"], p-dropdown[placeholder="Select Boarding Station"], select[aria-label="Boarding Station"]',
    confirm: 'input[formcontrolname="bookOnlyIfCnf"], input#confirmberths, input[name="confirmberths"]',
    upgrade: 'input[formcontrolname="autoUpgradationSelected"], input#autoUpgradation',
    gstToggle: 'input[formcontrolname="gstCheckbox"], input[type="checkbox"]:is([name="gst"], #gst)',
    gst: 'input[formcontrolname="gstNumber"], input#gstNumber, input[placeholder*="GSTIN" i]',
    gstName: 'input[formcontrolname="gstName"], input#gstName, input[formcontrolname="companyName"], input#companyName, input[placeholder="Company Name" i]',
    gstAddress: 'input[formcontrolname="companyAddress"], textarea[formcontrolname="companyAddress"], #companyAddress'
  };

  const text = (value) => String(value ?? "").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const show = (node) => node?.isConnected && node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility === "visible" && !node.closest("[aria-hidden=true]");
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector)).filter(show);
  const first = (selector, root) => all(selector, root)[0];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function until(read, attempts = 12, interval = 80) {
    for (let i = 0; i < attempts; i++) {
      const found = read();
      if (found) return found;
      if (i + 1 < attempts) await wait(interval);
    }
  }

  function mark(label, success) {
    (success ? result.filled : result.skipped).push(label);
  }

  function highlight(node) {
    node.animate?.([{outline: "2px solid #307b54"}, {outline: "2px solid transparent"}], {duration: 900});
  }

  function emitValue(input, value) {
    input.dispatchEvent(new InputEvent("input", {bubbles: true, inputType: "insertReplacementText", data: value}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
  }

  function setText(input, value, blur = true) {
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) ||
        input.disabled || input.readOnly) return false;
    if (input.value === String(value)) return true;
    if (preserve && blur && input.value.trim()) return false;
    const prototype = input instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value").set;
    setter.call(input, value);
    emitValue(input, input.type === "password" ? null : String(value));
    if (blur) {
      input.dispatchEvent(new FocusEvent("blur"));
      input.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
    }
    const applied = input.value === String(value);
    if (applied && blur) highlight(input);
    return applied;
  }

  function field(selector, value, label, index = 0) {
    if (value !== "" && value != null) mark(label, setText(all(selector)[index], value));
  }

  function passengerFields(input) {
    for (let row = input?.parentElement; row; row = row.parentElement) {
      const names = all(selectors.name, row);
      if (names.length > 1) return null;
      if (names.length === 1 && first(selectors.age, row)) return row;
    }
    return null;
  }

  function closeControl(node) {
    node.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
  }

  function stationIdentity(label) {
    const value = String(label ?? "").replace(/\s+/g, " ").trim();
    const codeFirst = /^([A-Z0-9]{2,6})\s*[-–—]\s*(.+)$/.exec(value);
    // IRCTC adds city and state text after the station code in a suggestion.
    const codeLast = /^(.+?)\s*(?:[-–—]\s*([A-Z0-9]{2,6})|\(([A-Z0-9]{2,6})\))(?=\s*(?:\(|\[|$))/i.exec(value);
    if (codeLast && (!codeFirst || codeLast[1].trim().length > codeFirst[1].length)) {
      return {name: text(codeLast[1]), code: text(codeLast[2] ?? codeLast[3])};
    }
    if (codeFirst) return {name: text(codeFirst[2]), code: text(codeFirst[1])};
    return {name: text(value), code: ""};
  }

  function stationMatches(candidate, wanted) {
    return matchesStation(stationIdentity(candidate), stationIdentity(wanted));
  }

  function matchesStation(option, query) {
    return query.code ? option.code === query.code :
      Boolean(query.name && (option.code === query.name || option.name === query.name));
  }

  function chooseOne(list, matches) {
    const hits = list.filter(matches);
    if (hits.length === 1) return hits[0];
  }

  function confirmedStation(input, wanted) {
    const selected = stationIdentity(input?.value);
    return selected.code ? matchesStation(selected, wanted) : matchesCodeLabel(input?.value, wanted);
  }

  function matchesCodeLabel(label, wanted) {
    const code = wanted.code || (/^[a-z0-9]{2,6}$/.test(wanted.name) ? wanted.name : "");
    if (!code || !label) return false;
    const codeLabel = new RegExp("(?:^" + code + "\\s*[-–—]|[-–—]\\s*" + code + "(?![a-z0-9]))", "i");
    return codeLabel.test(label.trim());
  }

  function stationChoices(input) {
    const selector = 'li[role="option"], .p-autocomplete-item, .ui-autocomplete-list-item, ' +
      '.ui-autocomplete-item, .p-autocomplete-option, .p-autocomplete-panel li, ' +
      '.ui-autocomplete-panel li, ul[role="listbox"] > li';
    const owner = [input.getAttribute("aria-controls"), input.getAttribute("aria-owns")]
      .filter(Boolean).join(" ").split(/\s+/);
    const related = owner.map((id) => document.getElementById(id)).filter(Boolean);
    const control = input.closest("p-autocomplete, p-auto-complete");
    let choices = related.flatMap((node) => all(selector, node));
    if (!choices.length && control) choices = all(selector, control);
    if (!choices.length) {
      const panels = all(".p-autocomplete-panel, .ui-autocomplete-panel, .p-autocomplete-overlay");
      if (panels.length === 1) choices = all(selector, panels[0]);
    }
    return [...new Set(choices.map((item) => item.closest('li, [role="option"]') ?? item))]
      .filter((item) => !item.closest('[aria-disabled="true"], .p-disabled, .ui-state-disabled'));
  }

  function optionMatchesStation(item, wanted) {
    const lines = (item.innerText || item.textContent || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const code = wanted.code || (/^[a-z0-9]{2,6}$/.test(wanted.name) ? wanted.name : "");
    const declared = text(item.getAttribute("data-station-code") || item.getAttribute("data-code"));
    if (declared && code) return declared === code;
    const labels = [item.getAttribute("aria-label"), item.getAttribute("title"), lines[0], lines.join(" ")];
    const parsed = labels.map(stationIdentity).find((label) => label.code);
    if (parsed) return matchesStation(parsed, wanted);
    return Boolean(code && (lines.some((line) => text(line) === code) || matchesCodeLabel(lines[0], wanted)));
  }

  function sendStationKey(input, key, keyCode, phase) {
    input.dispatchEvent(new KeyboardEvent(phase, {key, code: key, keyCode, which: keyCode,
      bubbles: true, cancelable: true}));
  }

  async function chooseStationWithKeys(input, option) {
    const focused = () => {
      const id = input.getAttribute("aria-activedescendant");
      const active = id && document.getElementById(id);
      return active ? active === option || option.contains(active) :
        option.matches('[aria-selected="true"], .ui-state-highlight, .p-highlight, .p-focus');
    };
    const count = stationChoices(input).length;
    for (let index = 0; index <= Math.min(count, 30); index++) {
      if (!show(option) || document.activeElement !== input) return;
      if (focused()) {
        sendStationKey(input, "Enter", 13, "keydown");
        sendStationKey(input, "Enter", 13, "keyup");
        return;
      }
      sendStationKey(input, "ArrowDown", 40, "keydown");
      sendStationKey(input, "ArrowDown", 40, "keyup");
      await wait(20);
    }
  }

  async function station(selector, wanted) {
    const getInput = () => first(selector);
    const input = getInput();
    if (!input || input.disabled || input.readOnly) return false;
    const target = stationIdentity(wanted);
    if (confirmedStation(input, target)) return true;
    const original = input.value;
    const query = target.code ? target.code.toUpperCase() : wanted.trim();
    const pendingQuery = text(original) === text(query);
    if (preserve && original.trim() && !pendingQuery) return false;
    input.click();
    input.focus();
    const readOption = () => {
      const active = getInput();
      if (!active || text(active.value) !== text(query)) return;
      return chooseOne(stationChoices(active), (item) => optionMatchesStation(item, target));
    };
    let option = readOption();
    if (!option) {
      if (input.value === query) emitValue(input, query);
      else if (!setText(input, query, false)) return false;
      option = await until(readOption, 36, 25);
    }
    if (!option && input === getInput() && input.value === query) {
      // Reopen the suggestions if this widget refreshes from individual keystrokes.
      setText(input, "", false);
      for (const [index, character] of [...query].entries()) {
        const keyCode = character.toUpperCase().charCodeAt(0);
        sendStationKey(input, character, keyCode, "keydown");
        setText(input, query.slice(0, index + 1), false);
        sendStationKey(input, character, keyCode, "keyup");
      }
      option = await until(readOption, 58, 25);
    }
    if (option) {
      option.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, cancelable: true}));
      option.click();
      const confirmed = () => confirmedStation(getInput(), target);
      let selectedStation = await until(confirmed, 9, 20);
      const keyboardOption = !selectedStation && getInput() === input && readOption();
      if (keyboardOption) {
        await chooseStationWithKeys(input, keyboardOption);
        selectedStation = await until(confirmed, 9, 20);
      }
      if (selectedStation) {
        const selected = getInput();
        selected.blur();
        if (confirmedStation(selected, target)) {
          highlight(selected);
          return true;
        }
      }
    }
    const active = getInput();
    if (active?.value === query && active.value !== original) setText(active, original, false);
    if (active === document.activeElement) {
      closeControl(active);
      active.blur();
    }
    return false;
  }

  async function select(control, aliases, customMatch) {
    if (!control || control.disabled || control.getAttribute("aria-disabled") === "true") return false;
    const spellings = aliases.filter((value) => value !== false && value != null).map(text);
    const match = (value) => customMatch ? customMatch(value) : spellings.includes(text(value));
    if (control instanceof HTMLSelectElement) {
      const available = [...control.options].filter((option) => !option.disabled);
      const option = chooseOne(available, (option) => match(option.value)) ??
        chooseOne(available, (option) => match(option.textContent));
      if (!option) return false;
      if (control.value === option.value) return true;
      control.value = option.value;
      control.dispatchEvent(new Event("input", {bubbles: true}));
      control.dispatchEvent(new Event("change", {bubbles: true}));
      highlight(control);
      return control.value === option.value;
    }

    const displayed = first('.p-dropdown-label, .ui-dropdown-label, .p-select-label', control);
    if (displayed && match(displayed.textContent)) return true;
    const trigger = first('.p-dropdown-trigger, .ui-dropdown-trigger, .p-select-dropdown, [role="combobox"]', control) ??
      (control.matches('[role="combobox"]') ? control : null);
    if (!trigger) return false;
    trigger.click();
    const option = await until(() => {
      const optionSelector = '[role="option"], .ui-dropdown-item, .p-dropdown-item, .p-select-option';
      const owner = trigger.getAttribute("aria-controls") ?? control.getAttribute("aria-controls");
      const list = owner && document.getElementById(owner);
      const local = all(optionSelector, list || control);
      const panels = all('.p-dropdown-panel, .ui-dropdown-panel, .p-select-overlay');
      const choices = local.length ? local : panels.length === 1 ? all(optionSelector, panels[0]) : [];
      return chooseOne(choices, (entry) => entry.getAttribute("aria-disabled") !== "true" &&
        (match(entry.textContent) || [...entry.querySelectorAll("strong")].some((label) => match(label.textContent))));
    }, 10);
    if (!option) {
      closeControl(trigger);
      if (trigger.getAttribute("aria-expanded") === "true") trigger.click();
      return false;
    }
    option.click();
    highlight(control);
    return true;
  }

  function check(control, checked) {
    if (!control || control.disabled) return false;
    if (control.checked !== checked) {
      const wrapper = control.closest("p-radiobutton, p-checkbox");
      const clickTarget = (wrapper && first(
        '.p-radiobutton-box, .ui-radiobutton-box, .p-checkbox-box, .ui-chkbox-box, [role="radio"], [role="checkbox"]',
        wrapper)) || [...(control.labels ?? [])].find(show) || (show(control) ? control : null);
      clickTarget?.click();
    }
    return control.checked === checked;
  }

  function availableInput(selector) {
    return Array.from(document.querySelectorAll(selector)).find((node) =>
      show(node) || show(node.closest("p-radiobutton, p-checkbox")));
  }

  function labeledRadio(pattern) {
    return chooseOne([...document.querySelectorAll('input[type="radio"]')].filter((input) => {
      const widget = input.closest("p-radiobutton");
      if (!show(input) && !show(widget)) return false;
      return [...(input.labels ?? []), widget].some((label) => label && pattern.test(label.textContent));
    }), (input) => !input.disabled);
  }

  async function chooseDate(input, iso) {
    if (!input || input.disabled) return false;
    const [year, month, day] = iso.split("-").map(Number);
    const dateText = iso.split("-").reverse().join("/");
    const matches = () => input.value.trim() === iso ||
      input.value.trim().split("/").map(Number).join("/") === [day, month, year].join("/");
    if (matches()) return true;
    if (preserve && input.value.trim()) {
      const today = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata"}).format(new Date());
      if (input.value.trim() !== today && input.value.trim() !== input.defaultValue) return false;
    }
    if (input.type === "date") return setText(input, iso);
    const calendar = input.closest("p-calendar, p-datepicker");
    if (!calendar) return setText(input, dateText);

    input.click();
    const panelSelector = ".ui-datepicker, .p-datepicker-panel, .p-datepicker";
    const panel = () => first(panelSelector, calendar) ?? all(panelSelector).find(
      (node) => node.querySelector("table td, .ui-datepicker-calendar, .p-datepicker-calendar"));
    const monthNames = Array.from({length: 12}, (_, index) =>
      new Intl.DateTimeFormat("en", {month: "long", timeZone: "UTC"}).format(Date.UTC(2020, index, 1)));
    for (let i = 0; i < 7; i++) {
      const popup = await until(panel, 4);
      if (!popup) break;
      const monthLabel = first(".ui-datepicker-month, .p-datepicker-month, .p-datepicker-select-month", popup);
      const yearLabel = first(".ui-datepicker-year, .p-datepicker-year, .p-datepicker-select-year", popup);
      const monthSelect = monthLabel?.matches("select") ? monthLabel : monthLabel?.querySelector("select");
      const yearSelect = yearLabel?.matches("select") ? yearLabel : yearLabel?.querySelector("select");
      const monthName = text(monthSelect?.selectedOptions?.[0]?.textContent ?? monthLabel?.textContent);
      const displayedMonth = monthNames.findIndex((name) => monthName &&
        name.toLowerCase().startsWith(monthName)) + 1;
      const shownYear = Number(yearSelect?.selectedOptions?.[0]?.textContent ?? yearLabel?.textContent);
      if (yearSelect && Number(yearSelect.value) !== year &&
          [...yearSelect.options].some((option) => Number(option.value) === year && !option.disabled)) {
        yearSelect.value = String(year);
        emitValue(yearSelect, String(year));
        await wait(50);
        continue;
      }
      const desiredMonth = monthSelect && [...monthSelect.options].find((option) =>
        !option.disabled && text(option.textContent) && monthNames[month - 1]?.toLowerCase().startsWith(text(option.textContent)));
      if (desiredMonth && monthSelect.value !== desiredMonth.value) {
        monthSelect.value = desiredMonth.value;
        emitValue(monthSelect, desiredMonth.value);
        await wait(50);
        continue;
      }
      if (!displayedMonth || !shownYear) break;
      const diff = (year - shownYear) * 12 + month - displayedMonth;
      if (diff === 0) {
        const days = all("td > a, td > button, td > span", popup);
        const target = chooseOne(days, (node) => node.textContent.trim() === String(day) &&
          !node.closest('.ui-datepicker-other-month, .p-datepicker-other-month, .ui-state-disabled, .p-disabled, [aria-disabled="true"]') &&
          !node.disabled);
        if (!target && days.length) {
          closeControl(input);
          return false;
        }
        if (!target) break;
        target.click();
        if (await until(matches, 5)) {
          highlight(input);
          return true;
        }
        break;
      }
      const navigation = first(diff > 0 ? ".ui-datepicker-next, .p-datepicker-next, .p-datepicker-next-button" :
        ".ui-datepicker-prev, .p-datepicker-prev, .p-datepicker-prev-button", popup);
      if (!navigation || navigation.disabled || navigation.classList.contains("ui-state-disabled")) break;
      navigation.click();
      await wait(45);
    }
    closeControl(input);
    if (!input.readOnly && !preserve) {
      setText(input, dateText);
      input.blur();
      await wait(100);
      return matches();
    }
    return matches();
  }

  const loginFields = () => {
    const username = first(selectors.username);
    const region = username?.closest('form, [role="dialog"], .ui-dialog, .p-dialog, app-login, app-login-form, app-login-dialog');
    const password = region && first(selectors.password, region);
    if (username && password && !password.matches('[autocomplete="new-password" i]')) {
      return {username, password};
    }
  };
  let fields = loginFields();
  if (!fields && action === "login" && openLogin) {
    const label = /^(?:log\s*in|sign\s*in)(?:\s*\/\s*register)?$/i;
    const trigger = all(':is(header, app-header, nav) :is(button, a, [role="button"])').find((node) =>
      !node.matches(':disabled, [aria-disabled="true"]') && label.test(node.textContent.replace(/\s+/g, " ").trim()));
    trigger?.click();
    fields = await until(loginFields, 30, 100);
  }
  const {username, password} = fields ?? {};
  const passengerRows = () => all(selectors.name);
  if (action === "journey") await until(() => first(selectors.from) && first(selectors.to), 20);
  if (action === "passengers" && !password) await until(() => passengerRows().length && first(selectors.age), 20);
  if (action === "passengers" && (!passengerRows().length || password)) {
    result.message = "The passenger form is not open yet.";
    return result;
  }
  if (username && password) {
    if (login.username && login.password && (action === "fill" || action === "login")) {
      if (preserve && ((username.value.trim() && username.value !== login.username) ||
          (!username.value.trim() && password.value))) {
        result.message = "Review the sign-in details already entered on IRCTC.";
        return result;
      }
      await page.step(startedAt);
      const current = loginFields();
      if (current?.username !== username || current.password !== password) return result;
      mark("username", setText(username, login.username));
      mark("password", setText(password, login.password));
    }
    result.message = login.username && login.password ? "Complete sign-in on IRCTC." :
      "Unlock or save your login in Rail Journey Autofill, then fill the IRCTC sign-in form.";
    return result;
  }
  if (action === "login") {
    result.message = "Open the IRCTC sign-in form first.";
    return result;
  }

  const from = first(selectors.from);
  const to = first(selectors.to);
  if (action === "search" && (!from || !to || passengerRows().length)) {
    result.message = "Open the journey search form before using Fill and search.";
    return result;
  }
  if ((from || to) && !passengerRows().length && journey) {
    if (journey.from) await station(selectors.from, journey.from);
    if (journey.to) await station(selectors.to, journey.to);
    if (journey.date) mark("travel date", await chooseDate(first(selectors.date), journey.date));
    if (journey.travelClass) {
      const className = classes[journey.travelClass];
      const classLabel = new RegExp("\\(" + journey.travelClass + "\\)", "i");
      mark("class", await select(first(selectors.travelClass), [], (label) =>
        [journey.travelClass, className].map(text).includes(text(label)) || classLabel.test(label)));
    }
    if (journey.quota) mark("quota", await select(first(selectors.quota),
      [journey.quota, quotas[journey.quota], journey.quota === "SS" && "Lower Berth/Sr.Citizen"]));
    if (first(selectors.train)) field(selectors.train, journey.train, "train number");
    for (const [label, selector, value] of [
      ["from station", selectors.from, journey.from], ["to station", selectors.to, journey.to]
    ]) {
      if (value) mark(label, confirmedStation(first(selector), stationIdentity(value)));
    }
    if (action === "search") {
      const required = ["from station", "to station", "travel date"];
      if (result.skipped.length || required.some((label) => !result.filled.includes(label))) {
        result.message = "Review the missing fields before searching.";
        return result;
      }
      const address = location.href;
      const fields = [selectors.from, selectors.to, selectors.date, selectors.travelClass, selectors.quota];
      const signature = () => JSON.stringify(fields.map((selector) => {
        const field = first(selector);
        return field?.value ?? field?.textContent.trim();
      }));
      const initial = signature();
      const find = () => {
        const form = first(selectors.from)?.closest("form") ?? document;
        return chooseOne(all('button, input[type="submit"]', form), (node) =>
          /^search(?: trains)?$/i.test((node.textContent || node.value || "").trim()));
      };
      const ready = () => /\/train-list\/?$/.test(location.pathname);
      const blocked = () => all('[role="dialog"], [role="alertdialog"], .ui-dialog, .p-dialog').some((node) =>
        !/\b(?:loading|processing|please wait)\b/i.test(node.textContent));
      await page.step(startedAt);
      const outcome = await page.clickWithRetry({find, ready, blocked,
        current: () => location.href === address && signature() === initial,
        delays: [5000, 10_000], timeout: 12_000});
      result.searched = outcome === "ready" || outcome === "clicked";
      result.message = result.searched ? "Search sent. Choose a train and availability on IRCTC." :
        outcome === "high-load" ? "IRCTC is still reporting high load. Try again when it is ready." :
          "Review the search form or any open IRCTC prompt.";
      return result;
    }
    result.message = "Review the journey and search on IRCTC.";
    return result;
  }

  if (passengerRows().length) {
    const limit = ["TQ", "PT"].includes(journey?.quota) ? 4 : 6;
    for (let index = 0; index < Math.min(passengers.length, limit); index++) {
      const person = passengers[index];
      const name = "passenger " + (index + 1);
      if (passengerRows().length <= index) {
        const add = all('button, a, [role="button"], span.prenext').find((control) => {
          const label = control.getAttribute("aria-label") || control.title || control.textContent;
          return /^\+?\s*add\s+(?:(?:a|new)\s+)?passenger$/i.test(label.trim()) &&
            !control.disabled && control.getAttribute("aria-disabled") !== "true";
        });
        const count = passengerRows().length;
        if (add) (add.closest("button, a") ?? add).click();
        if (!add || !(await until(() => passengerRows().length > count))) {
          result.skipped.push(name + " row");
          continue;
        }
      }
      const input = passengerRows()[index];
      const row = passengerFields(input);
      const personControl = (selector) => row ? first(selector, row) :
        all(selector).length === passengerRows().length ? all(selector)[index] : undefined;
      if (preserve && input.value.trim() && text(input.value) !== text(person.name)) {
        result.skipped.push(name + " row already has a different name");
        continue;
      }
      if (person.name) mark(name + " name", setText(input, person.name));
      if (person.age) mark(name + " age", setText(personControl(selectors.age), person.age));
      for (const [kind, label, names] of [
        ["gender", "gender", genderOptions], ["berth", "berth", berthChoices], ["food", "meal", foodOptions]
      ]) {
        const value = person[kind];
        if (!value) continue;
        const widget = personControl(selectors[kind]);
        const mealToggle = kind === "food" && value === "D" && (row ?
          [...row.querySelectorAll(selectors.noFood)].find((node) =>
            show(node) || show(node.closest("p-checkbox"))) : personControl(selectors.noFood));
        mark(name + " " + label, mealToggle ? check(mealToggle, true) :
          await select(widget, [value, names[value], kind === "berth" && names[value] + " Berth",
            kind === "food" && value === "D" && "No Food/Beverages"]));
      }
    }
    if (passengers.length > limit) result.skipped.push("passengers above the quota limit");
    if (journey) {
      field(selectors.mobile, journey.mobile, "mobile");
      field(selectors.coach, journey.coach, "coach");
      if (journey.confirmed) mark("confirmed berths", check(availableInput(selectors.confirm), true));
      if (journey.autoUpgrade) mark("automatic class upgrade", check(availableInput(selectors.upgrade), true));
      const boarding = first(selectors.boarding) ?? chooseOne(all("p-dropdown, p-select"),
        (node) => /\bboarding (?:station|point)\b/i.test(node.textContent));
      if (journey.boarding) mark("boarding station", await select(boarding,
        [], (label) => stationMatches(label, journey.boarding)));
      if (journey.insurance) {
        const no = journey.insurance === "no";
        const insurance = availableInput('input[name="travelInsurance"][value="' + (no ? "no" : "yes") + '"], ' +
          'input[name="travelInsurance"][value="' + (no ? "0" : "1") + '"], ' +
          'p-radiobutton[value="' + journey.insurance + '"] input, p-radiobutton#insurance' + (no ? "No" : "Yes") + " input");
        mark("travel insurance", check(insurance ?? labeledRadio(no ?
          /(?:no,\s*i|i don['’]t want|without).*travel insurance/i : /yes.*travel insurance/i), true));
      }
      if (journey.payment) {
        const value = journey.payment === "upi" ? "2" : "3";
        const terms = {upi: /\bupi\b/i, card: /\b(?:card|cards|net banking)\b/i, wallet: /\b(?:card|cards|net banking)\b/i};
        const radios = Array.from(document.querySelectorAll('input[type="radio"][name="paymentType"]'))
          .filter((node) => show(node) || show(node.closest("p-radiobutton")));
        const radio = (journey.payment === "wallet" ?
          chooseOne(radios, (option) => /e-?wallet/i.test(option.value)) : null) ??
          chooseOne(radios, (option) => option.value === value) ??
          labeledRadio(terms[journey.payment] ?? /$^/);
        mark("payment preference", check(radio, true));
      }
      if (journey.gst || journey.gstName || journey.gstAddress) {
        const toggle = availableInput(selectors.gstToggle);
        if (toggle) check(toggle, true);
        await until(() => first(selectors.gst) || first(selectors.gstName), 5);
        field(selectors.gst, journey.gst, "GSTIN");
        field(selectors.gstName, journey.gstName, "GST business name");
        field(selectors.gstAddress, journey.gstAddress, "GST business address");
      }
    }
    result.message = "Review the passenger form on IRCTC.";
    return result;
  }

  result.message = "Use an open journey search, passenger form, or sign-in form.";
  return result;
}
