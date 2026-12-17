export async function selectPayment({mode, openUpi = false}) {
  const stopped = (message) => ({filled: [], skipped: [], message});
  if (location.protocol !== "https:" || !["www.irctc.co.in", "irctc.co.in"].includes(location.host) ||
      !location.pathname.startsWith("/nget/") || !["upi", "card", "wallet"].includes(mode)) {
    return stopped("Save a payment preference and open the IRCTC payment page.");
  }

  const visible = (node) => node?.isConnected && node.getClientRects().length &&
    getComputedStyle(node).visibility === "visible" && !node.closest('[aria-hidden="true"]');
  const securityPrompt = () => [...document.querySelectorAll(
    '#captcha, input[formcontrolname="captcha"], input[name="captcha" i], input[placeholder*="captcha" i], input[autocomplete="one-time-code"], input[formcontrolname="otp"], [role="alertdialog"], [role="dialog"], app-captcha'
  )].some(visible);
  const visibleMatches = (selector, pattern) => [...document.querySelectorAll(selector)].filter((node) =>
    visible(node) && !node.matches('[disabled], [aria-disabled="true"]') &&
    pattern.test([node.textContent, node.getAttribute("aria-label"), ...[...node.querySelectorAll("img")]
      .flatMap((img) => [img.alt, img.getAttribute("src")])].filter(Boolean).join(" ")));

  async function waitFor(read) {
    const path = location.pathname;
    for (let attempt = 0; attempt < 24; attempt++) {
      if (location.pathname !== path || securityPrompt()) return;
      const value = read();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 125));
    }
  }

  const href = location.href;
  await globalThis.railJourneyPage.step(performance.now());
  if (location.href !== href || securityPrompt()) return stopped("Review the payment page on IRCTC.");
  const only = (nodes) => nodes.length === 1 ? nodes[0] : null;
  const wallet = mode === "wallet";
  const group = await waitFor(() => only(visibleMatches(".bank-type", wallet ?
    /(?:irctc\s*)?e[\s-]?wallet/i : /\bmultiple payment services?\b/i)));
  if (!group) return stopped("Open IRCTC’s payment page and check that your saved payment option is available.");
  group.click();
  if (!wallet) {
    const providerLabel = /\bpaytm\b|\/78\.png\b/i;
    const provider = await waitFor(() => only(visibleMatches(".bank-text", providerLabel)) ??
      only(visibleMatches(".col-pad", providerLabel)));
    if (!provider) return stopped("Choose an available provider on IRCTC’s Multiple Payment Service tab.");
    provider.click();
  }

  const label = wallet ? "IRCTC eWallet" : "Paytm";
  const checkoutButton = () => only([...document.querySelectorAll("button")].filter((button) =>
    visible(button) && !button.closest('[disabled], [aria-disabled="true"], .p-disabled, .disable-book') &&
    (wallet ? /^(?:add and pay|pay\s*(?:&|and)\s*book)$/i : /^pay\s*(?:&|and)\s*book$/i).test(button.textContent.trim())));
  if (mode === "upi" && openUpi && location.pathname.startsWith("/nget/booking/")) {
    const checkout = await waitFor(checkoutButton);
    if (checkout) {

      const pending = globalThis.railFormKitUpiCheckout;
      if (pending?.href === href && Date.now() - pending.started < 8000) {
        return {filled: ["payment provider"], skipped: [], message: "Paytm checkout is already opening."};
      }
      globalThis.railFormKitUpiCheckout = {href, started: Date.now()};
      checkout.click();
      return {filled: ["payment provider"], skipped: [], message: "Paytm checkout opened. Scan the QR shown by Paytm and approve the payment in your UPI app."};
    }
  }
  const button = checkoutButton();
  if (button) {
    button.scrollIntoView({block: "nearest"});
    button.animate([{outline: "3px solid #307b54"}, {outline: "3px solid transparent"}], {duration: 2500});
  }
  return {filled: ["payment provider"], skipped: [], message: label + " selected. Review and complete payment on IRCTC."};
}
