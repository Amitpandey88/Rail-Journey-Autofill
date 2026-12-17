export async function selectSavedTrain({journey, className, open, refresh = false}) {
  const onResults = () => /\/nget\/(?:booking\/)?train-list\/?$/.test(location.pathname);
  if (location.protocol !== "https:" || !["www.irctc.co.in", "irctc.co.in"].includes(location.host) ||
      !onResults()) {
    return {status: "stopped", message: "Open the IRCTC train results first."};
  }

  const visible = (node) => node?.getClientRects().length && getComputedStyle(node).visibility === "visible" &&
    !node.closest('[aria-hidden="true"]');
  const all = (selector, root = document) => [...root.querySelectorAll(selector)].filter(visible);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const words = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const normalize = (value) => words(value).toLowerCase();
  const paused = (message) => ({status: "stopped", message});
  const dialog = () => all('.ui-dialog, .p-dialog, [role="dialog"], [role="alertdialog"], input#pwd, input[formcontrolname="password"]').some(
    (node) => node.matches('input[type="password"]') || /confirm|sign in|log\s*in|captcha|otp|boarding/i.test(node.textContent) && !/high load/i.test(node.textContent));

  async function poll(read, attempts = 20) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (dialog() || !onResults()) return;
      const value = read();
      if (value) return value;
      if (attempt + 1 < attempts) await wait(100);
    }
  }

  if (!journey?.train || !/^\d{5}$/.test(journey.train)) {
    return paused("Save an exact five-digit train number first.");
  }

  const searchMatches = () => {
    const fields = [
      ['#origin input, p-autocomplete[formcontrolname="origin"] input', journey.from],
      ['#destination input, p-autocomplete[formcontrolname="destination"] input', journey.to]
    ];
    for (const [selector, expected] of fields) {
      const [field] = all(selector);
      if (!field || !expected) continue;
      const value = normalize(field.value);
      const station = normalize(expected);
      if (value !== station && !value.split(/[^a-z0-9]+/).includes(station) &&
          !value.startsWith(station + " - ")) return false;
    }
    const [date] = all('#jDate input, input[formcontrolname="journeyDate"], [formcontrolname="journeyDate"] input');
    const [year, month, day] = (journey.date ?? "").split("-");
    return !date || date.value === journey.date || date.value === [day, month, year].join("/");
  };
  if (open && !searchMatches()) return paused("Open results for the saved route and travel date.");

  const trainCard = () => {
    const cards = all('app-train-avl-enq, [data-train-card]');
    const exact = cards.filter((card) => {
      const title = all('.train-heading, h2, h3, h4, [data-train-heading]', card)[0];
      return title?.textContent.split(/\D+/).includes(journey.train);
    });
    if (exact.length === 1) return exact[0];
  };
  const card = await poll(trainCard, 60);
  if (!card) return paused(dialog() ? "Complete the IRCTC prompt. The flow will resume on the results." :
    "Train " + journey.train + " was not found in the visible results.");
  const title = all('.train-heading, h2, h3, h4, [data-train-heading]', card)[0];
  title?.scrollIntoView({block: "center"});
  if (!open) {
    title?.animate([{outline: "3px solid #307b54"}, {outline: "3px solid transparent"}], {duration: 3000});
    return paused("Found train " + journey.train + ". Choose availability on IRCTC.");
  }
  if (!journey.travelClass || !journey.date || !className) return paused("Save a travel date and class first.");
  if (dialog()) return paused("Review the message shown by IRCTC to continue.");

  const classCode = journey.travelClass.toLowerCase();
  const classLabel = normalize(className);
  const classMatch = (node) => {
    if (!node) return false;
    const label = normalize(node.textContent);
    return node.getAttribute("data-travel-class")?.toLowerCase() === classCode ||
      label === classLabel || label === classCode || label.includes("(" + classCode + ")");
  };
  const dateValue = new Date(journey.date + "T12:00:00Z");
  if (!Number.isFinite(dateValue.getTime())) return paused("Save a valid travel date first.");
  const dateTokens = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", timeZone: "UTC"})
    .format(dateValue).toLowerCase().split(" ");
  const day = "0?" + Number(dateTokens[0]);
  const month = dateTokens[1];
  const dateLabel = new RegExp("\\b(?:" + day + "[\\s,-]+" + month + "|" + month + "[\\s,-]+" + day + ")\\b", "i");
  const numericDate = journey.date.split("-").reverse().join("/");
  const dateCards = (train) => {
    if (!train) return [];
    const dates = all('td .pre-avl, td.link .avlDay, [data-availability-date]', train).filter((node) =>
      node.hasAttribute("data-availability-date") ? node.getAttribute("data-availability-date") === journey.date :
        dateLabel.test(words(node.textContent)) || words(node.textContent).split(/\s+/).includes(numericDate));
    return dates.filter((node) => !dates.some((other) => other !== node && other.contains(node)));
  };
  const classTabs = (train) => {
    const selector = 'p-tabmenu .ui-tabmenuitem, p-tabmenu .p-tabmenuitem, [role="tab"]';
    const tabs = all(selector, train);
    return tabs.filter((node) => !tabs.some((other) => other !== node && other.contains(node)));
  };
  const selectedTab = (tabs) => tabs.find((tab) => tab.getAttribute("aria-selected") === "true" ||
    tab.classList.contains("ui-state-active") || tab.classList.contains("p-highlight") ||
    tab.classList.contains("p-tabmenuitem-active") ||
    tab.querySelector('.ui-state-active, .p-highlight, [aria-selected="true"], [aria-current="page"]'));
  const available = (node) => /\b(?:available|avl|curr[_\s-]*avbl)\s*[-–:\s]\s*0*[1-9]\d*\b/i.test(node.textContent) &&
    !/\b(?:not available|regret|cancelled|departed|wl|rac)\b/i.test(node.textContent);
  const tabs = classTabs(card);
  const wasSelected = classMatch(selectedTab(tabs));
  const previousDates = new Map(dateCards(card).map((node) => [node, words(node.textContent)]));
  const refreshControl = () => {
    const train = trainCard();
    if (!train) return;
    const chips = all('div.pre-avl, [data-travel-class]', train).filter(classMatch);
    const options = chips.filter((node) => /\brefresh\b/i.test(node.textContent));
    const controls = options.filter((node) => !options.some((other) => other !== node && node.contains(other)));
    if (controls.length === 1) return controls[0].querySelector('button, a, [role="button"]') ?? controls[0];
  };
  const page = globalThis.railJourneyPage;
  const current = () => onResults() && searchMatches() && Boolean(trainCard());
  const fresh = (date) => !previousDates.has(date) || previousDates.get(date) !== words(date.textContent);
  const refreshedDate = () => dateCards(trainCard()).some(fresh);
  if (refreshControl()) {
    const outcome = await page.clickWithRetry({find: refreshControl, ready: refreshedDate,
      current, blocked: dialog, delays: [1500, 2000], timeout: 7000});
    if (outcome === "high-load") return paused("IRCTC is still reporting high load for this class.");
    if (outcome === "stopped") return paused("Review the message on IRCTC before continuing.");
  } else if (!wasSelected || refresh) {
    const matches = tabs.filter(classMatch);
    const chips = all('div.pre-avl, [data-travel-class]', card).filter(classMatch);
    const controls = matches.length ? matches : chips;
    if (controls.length !== 1) return paused("The saved class could not be identified on train " + journey.train + ".");
    const [target] = controls;
    (target.querySelector("a, button, [role='tab']") ?? target).click();
  }

  const chosenDate = () => {
    const train = trainCard();
    const dates = dateCards(train);
    if (dates.length !== 1) return;
    const [date] = dates;
    const active = selectedTab(classTabs(train));
    const refreshed = fresh(date);
    if (active && !classMatch(active)) return;
    if (((wasSelected && !refresh) || refreshed) && available(date)) return date;
  };
  const date = await poll(chosenDate, 70);
  if (!date) return paused(dialog() ? "Complete the IRCTC prompt to resume." :
    "Train " + journey.train + " has no verified available seats for the saved date and class.");
  date.click();

  const bookButton = () => {
    const train = trainCard();
    if (!train || !chosenDate()) return;
    const buttons = all('button, a[role="button"]', train).filter((node) =>
      normalize(node.textContent) === "book now" &&
      !node.closest('[disabled], .disable-book, .p-disabled, .ui-state-disabled, [aria-disabled="true"]'));
    if (buttons.length === 1) return buttons[0];
  };
  const book = await poll(bookButton, 25);
  if (!book || dialog()) return paused("Review availability and the Book Now button on IRCTC.");
  const outcome = await page.clickWithRetry({find: bookButton, ready: () => !onResults() || dialog(),
    current, blocked: dialog, delays: [5000, 10_000], timeout: 4000});
  if (outcome === "high-load") return paused("IRCTC is still reporting high load for Book Now.");
  if (outcome === "stopped") return paused("Review availability before trying Book Now again.");
  return {status: "opened", message: "Book Now selected. Respond to any IRCTC sign-in or station confirmation."};
}
