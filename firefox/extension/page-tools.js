(() => {
  if (globalThis.railJourneyPage) return;

  const dialogSelector = '[role="dialog"], [role="alertdialog"], .ui-dialog, .p-dialog';
  const notices = '.ui-toast-message, .p-toast-message, .ui-growl-item-container, .toast, ' +
    '.ui-messages-error, .p-message-error, [role="alert"], ' + dialogSelector;
  const visible = (node) => Boolean(node?.getClientRects().length &&
    getComputedStyle(node).visibility === "visible" && !node.closest('[hidden], [aria-hidden="true"]'));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const step = (start) => wait(Math.max(0, 2000 - (performance.now() - start)));

  function retryNotices() {
    const matches = new Map();
    for (const node of document.querySelectorAll(notices)) {
      if (!visible(node)) continue;
      const text = node.innerText.replace(/\s+/g, " ").trim();
      if (!/\b(?:high|heavy)\s+(?:(?:server|system)\s+)?(?:load|traffic)\b/i.test(text) ||
          !/\bretry\b|\btry again\b/i.test(text)) continue;
      const element = node.closest('.ui-toast-message, .p-toast-message, .ui-growl-item-container, .toast, ' +
        dialogSelector) ?? node;
      const duration = /\b(?:in|after)\s+(\d+)\s*(seconds?|minutes?|hours?)\b/i.exec(text);
      const units = {s: 1000, m: 60_000, h: 3_600_000};
      matches.set(element, {element, text, delay: duration ? Number(duration[1]) *
        units[duration[2][0].toLowerCase()] : 0});
    }
    return [...matches.values()];
  }

  function dismiss({element}) {
    const dialog = element.closest(dialogSelector);
    if (!visible(dialog)) return true;
    const buttons = [...dialog.querySelectorAll('button, a[role="button"]')].filter((button) =>
      visible(button) && !button.matches(':disabled, [aria-disabled="true"]') &&
      /^(ok|close|dismiss)$/i.test((button.getAttribute("aria-label") || button.title || button.textContent).trim()));
    if (buttons.length !== 1) return false;
    buttons[0].click();
    return true;
  }

  async function clickWithRetry({find, ready, current, blocked = () => false, delays, timeout}) {
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (ready()) return "ready";
      const button = find();
      if (!current() || blocked() || !visible(button) ||
          button.closest(':disabled, [aria-disabled="true"]')) return "stopped";

      let old = retryNotices();
      button.click();
      const until = performance.now() + timeout;
      let notice;
      while (performance.now() < until) {
        if (ready()) return "ready";
        if (!current()) return "stopped";
        const active = retryNotices();
        notice = active.filter(({element, text}) => !old.some((item) =>
          item.element === element && item.text === text)).sort((a, b) => b.delay - a.delay)[0];
        if (notice || blocked()) break;
        old = old.filter(({element, text}) => active.some((item) =>
          item.element === element && item.text === text));
        await wait(75);
      }
      if (!notice) return "clicked";
      const delay = Math.max(delays[attempt] ?? 0, notice.delay);
      if (attempt === delays.length || delay > 30_000) return "high-load";
      await wait(delay);
      if (ready()) return "ready";
      if (!current() || !dismiss(notice)) return "stopped";
    }
  }

  globalThis.railJourneyPage = {step, clickWithRetry};
})();
