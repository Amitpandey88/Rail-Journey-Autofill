export async function continueForm(stage, elapsed = 0) {
  const stopped = (message) => ({advanced: false, message});
  if (location.protocol !== "https:" || !["www.irctc.co.in", "irctc.co.in"].includes(location.host) ||
      !location.pathname.startsWith("/nget/booking/")) return stopped("Open the IRCTC booking form first.");

  const visible = (node) => node?.getClientRects().length && getComputedStyle(node).visibility === "visible" &&
    !node.closest('[aria-hidden="true"]');
  const path = location.pathname;
  const start = performance.now() - elapsed;
  const review = stage === "review";
  const screenSelector = review ? "#review, app-review" :
    "app-passenger, app-passenger-input, form:has(input[formcontrolname='passengerName'])";
  const screen = document.querySelector(screenSelector);
  const security = '[role="alertdialog"], .ui-dialog, .p-dialog, [role="dialog"], app-captcha, ' +
    '.captcha-container, #captcha, [formcontrolname="captcha"], input[name="captcha" i], ' +
    'input[placeholder*="captcha" i], input[placeholder*="enter the text" i], img[alt*="captcha" i], ' +
    'img[src*="captcha" i], input[autocomplete="one-time-code"], input[formcontrolname="otp"]';
  if (!screen || (!visible(screen) && ![...screen.querySelectorAll("button, input")].some(visible))) {
    return stopped("Waiting for IRCTC’s " + (review ? "review" : "passenger") + " form.");
  }
  const promptOpen = () => [...document.querySelectorAll(security)].some(visible);
  if (promptOpen()) {
    return stopped("Complete the IRCTC prompt and continue on the site.");
  }
  if ([...screen.querySelectorAll('input[type="checkbox"]:required:not(:checked), [role="checkbox"][aria-required="true"][aria-checked="false"]')].some(visible)) {
    return stopped("Review and complete the required choices on IRCTC.");
  }

  const label = review ? /^(continue|continue to payment|proceed to payment)$/i :
    /^(continue|review journey|continue to review)$/i;
  const matches = (root) => [...root.querySelectorAll("button")].filter((button) =>
    visible(button) && !button.closest('[disabled], [aria-disabled="true"], .p-disabled, .disable-book') &&
    label.test(button.textContent.trim().replace(/\s+/g, " ")));
  await globalThis.railJourneyPage.step(start);
  if (location.pathname !== path || document.querySelector(screenSelector) !== screen) {
    return stopped("IRCTC has moved to the next page.");
  }
  if (promptOpen()) return stopped("Complete the IRCTC prompt and continue on the site.");
  const local = matches(screen);
  const buttons = local.length ? local : matches(document);
  if (buttons.length !== 1) return stopped("Use the Continue button on IRCTC when it is available.");

  buttons[0].click();
  return {advanced: true, message: review ? "Opening IRCTC payment." : "Opening the journey review."};
}
