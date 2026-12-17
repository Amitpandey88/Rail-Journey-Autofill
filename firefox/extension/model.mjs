export const classes = {
  "1A": "First AC", "2A": "AC 2 Tier", "3A": "AC 3 Tier", "3E": "AC 3 Economy",
  CC: "AC Chair Car", EC: "Executive Chair Car", EA: "Executive Anubhuti",
  SL: "Sleeper", FC: "First Class", "2S": "Second Sitting"
};

export const berthChoices = {
  "": "Any berth", LB: "Lower", MB: "Middle", UB: "Upper",
  SL: "Side Lower", SU: "Side Upper", WS: "Window Side"
};

export const quotas = {
  GN: "General", TQ: "Tatkal", PT: "Premium Tatkal", LD: "Ladies", SS: "Lower Berth / Sr. Citizen"
};

export const genderOptions = {"": "Choose on IRCTC", M: "Male", F: "Female", T: "Transgender"};
export const foodOptions = {"": "Choose on IRCTC", V: "Veg", N: "Non-Veg", J: "Jain", D: "No Food"};
export const paymentNames = {upi: "BHIM / UPI", card: "Cards / net banking", wallet: "IRCTC eWallet"};
export const storageKey = "rail-form-kit";
export const autoFillKey = "rail-form-kit-auto-fill";
export const siteAccess = {origins: ["https://www.irctc.co.in/*", "https://irctc.co.in/*"]};
export const accessKey = (tabId) => "rail-form-kit-tab-access:" + tabId;

export function isBookingUrl(url) {
  return url.protocol === "https:" && ["www.irctc.co.in", "irctc.co.in"].includes(url.host) &&
    url.pathname.startsWith("/nget/");
}

export function profilePayload(data, action) {
  return {journey: data.journeys.find(({id}) => id === data.journeyId) ?? null,
    passengers: data.parties.find(({id}) => id === data.partyId)?.passengers ?? [],
    login: {}, classes, quotas, berthChoices, genderOptions, foodOptions, action};
}

export const passenger = () => ({name: "", age: "", gender: "", berth: "", food: ""});

export function newJourney() {
  return {id: crypto.randomUUID(), title: "", from: "", to: "", date: "", originDate: "",
    train: "", travelClass: "", quota: "TQ", boarding: "", coach: "", mobile: "",
    insurance: "", payment: "", confirmed: false, autoUpgrade: false, gst: "", gstName: "", gstAddress: ""};
}

export function newParty() {
  return {id: crypto.randomUUID(), title: "", passengers: [passenger()]};
}

export const emptyData = () => ({
  journeys: [], parties: [], journeyId: "", partyId: "", login: {username: "", password: ""}
});

const encode = new TextEncoder();
const decode = new TextDecoder();
const bytes = (base64) => Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
const base64 = (data) => btoa(Array.from(new Uint8Array(data), (byte) => String.fromCharCode(byte)).join(""));

export async function vaultKey(passphrase, salt) {
  const base = await crypto.subtle.importKey("raw", encode.encode(passphrase), "PBKDF2",
    false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name: "PBKDF2", salt: bytes(salt), iterations: 600000,
    hash: "SHA-256"}, base, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
}

export function newSalt() {
  return base64(crypto.getRandomValues(new Uint8Array(16)));
}

export async function seal(data, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name: "AES-GCM", iv}, key,
    encode.encode(JSON.stringify(data)));
  return {version: 1, mode: "vault", salt, iv: base64(iv), ciphertext: base64(ciphertext)};
}

export async function unseal(record, key) {
  const plaintext = await crypto.subtle.decrypt({name: "AES-GCM", iv: bytes(record.iv)},
    key, bytes(record.ciphertext));
  return JSON.parse(decode.decode(plaintext));
}

const DAY = 86400000;
const offset = 19800000;

export function openingTime({date, originDate, travelClass}, now = Date.now()) {
  const nonAc = ["SL", "FC", "2S"].includes(travelClass);
  const departure = originDate || date;
  const openingDay = departure ? Date.parse(departure + "T00:00:00Z") - DAY :
    Math.floor((now + offset) / DAY) * DAY;
  const start = openingDay + (nonAc ? 11 : 10) * 3600000 - offset;
  return {start: !departure && now >= start ? start + DAY : start,
    hour: nonAc ? "11:00 AM" : "10:00 AM", dated: Boolean(departure)};
}
