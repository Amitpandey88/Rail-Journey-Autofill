import {I as selectors, i as isIrctcPage} from "./constants-GZELFhFh.js";
import {readAutofill as isAutoFillEnabled, readSavedLogin} from "./plan-CWxgKyYH.js";
import {isVisible} from "./booking-retry.js";
import {waitForStep} from "./booking-time.js";

const userSelector = [
  ...selectors.LOGIN_USERNAME, 'input[autocomplete="username" i]', 'input[name="username" i]',
  'input[formcontrolname="username" i]', 'input[placeholder*="user id" i]',
  'input[placeholder*="user name" i]', 'input[aria-label*="username" i]', 'input[aria-label*="user id" i]'
].join(", ");
const passwordSelector = 'input[type="password"], input[autocomplete="current-password" i], input[formcontrolname="password" i]';
const loginPanel = 'app-login, app-login-form, app-login-dialog';
const loginRegion = loginPanel + ', form, [role="dialog"], .ui-dialog, .p-dialog';
const signInText = /^(?:log\s*in|sign\s*in)$/i;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const label = (node) => (node.innerText || node.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ");
const writable = (node) => isVisible(node) && !node.readOnly &&
  !node.matches(':disabled, [aria-disabled="true"], [type="hidden"]');

export const isLoginPage = () => /^\/nget\/(?:booking\/)?login(?:\/|$)/i.test(location.pathname);

export function findLoginFields() {
  if (!isIrctcPage(location.href)) return null;
  for (const password of document.querySelectorAll(passwordSelector)) {
    if (!writable(password) || password.matches('[autocomplete="new-password" i]')) continue;
    const area = password.closest(loginRegion) ?? (isLoginPage() ? document : null);
    if (!area || [...area.querySelectorAll(passwordSelector)].filter(isVisible).length !== 1) continue;
    const user = [...area.querySelectorAll(userSelector)].filter((input) =>
      ["text", "email", "tel"].includes(input.type) && writable(input));
    if (user.length !== 1) continue;
    const hasSignIn = [...area.querySelectorAll('button, [role="button"], h1, h2, h3, [role="heading"]')]
      .some((control) => isVisible(control) && signInText.test(label(control)));
    if (isLoginPage() || area.closest?.(loginPanel) || hasSignIn) {
      return {username: user[0], password};
    }
  }
  return null;
}

function setLoginValue(input, value) {
  if (!input.isConnected || !writable(input)) return false;
  if (input.value !== value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", {bubbles: true, composed: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
  }
  return input.value === value;
}

export async function fillLoginFields(fields, preferences, {onlyEmpty = false} = {}) {
  const username = preferences?.irctcUsername?.trim();
  const password = preferences?.irctcPassword;
  if (!username || typeof password !== "string" || !password.length) return [];
  await waitForStep(performance.now());
  const current = findLoginFields();
  if (current?.username !== fields.username || current.password !== fields.password) return [];
  if (onlyEmpty && ((fields.username.value && fields.username.value !== username) || fields.password.value)) return [];

  const filled = [];
  if (setLoginValue(fields.username, username)) {
    filled.push("loginUsername");
    if (setLoginValue(fields.password, password)) filled.push("loginPassword");
  }
  return filled;
}

export async function prepareLogin(preferences, {openDialog = false} = {}) {
  if (!preferences?.irctcUsername?.trim() || !preferences?.irctcPassword?.length) {
    throw new Error("Enter your IRCTC user ID and password in Preferences.");
  }
  let fields = findLoginFields();
  if (!fields && openDialog && !isLoginPage()) {
    const buttons = document.querySelectorAll(':is(header, app-header, nav) :is(a, button, [role="button"])');
    const trigger = [...buttons].find((button) => isVisible(button) &&
      !button.matches(':disabled, [aria-disabled="true"]') &&
      /^(?:log\s*in|sign\s*in)(?:\s*\/\s*register)?$/i.test(label(button)));
    trigger?.click();
  }

  for (let attempt = 0; !fields && attempt < 30; attempt++) {
    await delay(100);
    fields = findLoginFields();
  }
  if (!fields) throw new Error("Open the IRCTC sign-in form, then choose Fill Login again.");
  const filled = await fillLoginFields(fields, preferences);
  if (filled.length !== 2) throw new Error("IRCTC changed the sign-in form. Open it and try Fill Login again.");
  return filled;
}

export function watchSavedLogin() {
  const checked = new WeakSet();
  let pending = false;

  async function check() {
    pending = false;
    const fields = findLoginFields();
    if (!fields || checked.has(fields.password) || !await isAutoFillEnabled() || checked.has(fields.password)) return;
    checked.add(fields.password);
    const preferences = await readSavedLogin();
    if (findLoginFields()?.password === fields.password) {
      await fillLoginFields(fields, preferences, {onlyEmpty: true});
    }
  }

  function queueCheck() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => void check().catch(() => {}));
  }

  const observer = new MutationObserver(queueCheck);
  observer.observe(document.body, {childList: true, subtree: true, attributes: true,
    attributeFilter: ["hidden", "aria-hidden", "class", "style", "disabled", "type"]});
  queueCheck();
}
