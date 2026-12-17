import {readProfile} from "./legacy-vault.mjs";
import {isoDay} from "./booking-time.mjs";
import {classes, emptyData, newJourney, newParty, quotas} from "./model.mjs";

const normalize = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function passenger(person) {
  const food = {VEG: "V", NONVEG: "N", JAIN: "J", NOFOOD: "D"};
  const preferences = {LOWER: "LB", MIDDLE: "MB", UPPER: "UB", SIDELOWER: "SL", SIDEUPPER: "SU"};
  const berth = normalize(person.berthPreference);
  const meal = normalize(person.foodPreference);
  return {name: String(person.name).trim(), age: String(person.age ?? ""),
    gender: normalize(person.gender).slice(0, 1),
    berth: preferences[berth] ?? (/^(LB|MB|UB|SL|SU|WS)$/.test(berth) ? berth : ""),
    food: person.noFood ? "D" : food[meal] ?? (/^[VNJD]$/.test(meal) ? meal : "")};
}

function oldLogin(profile) {
  const {irctcUsername, irctcPassword} = profile?.preferences ?? {};
  if (irctcUsername && irctcPassword) return {username: irctcUsername, password: irctcPassword};
}

export async function readLegacyLogin() {
  return oldLogin((await readProfile().catch(() => ({}))).data);
}

export async function readLegacyProfiles() {
  const [{data: profile}, values] = await Promise.all([readProfile().catch(() => ({})),
    browser.storage.local.get("irctc_passenger_profiles")]);
  const savedGroups = values.irctc_passenger_profiles;
  if (!profile && !Array.isArray(savedGroups)) return;
  const data = emptyData();
  const prefs = profile?.preferences ?? {};
  const payment = {UPI: "upi", EWALLET: "wallet", CARD: "card"};
  const slots = profile?.journeys ?? (profile?.journeyDetails ? [profile.journeyDetails] : []);
  slots.forEach((slot, index) => {
    const from = slot?.fromStationCode || slot?.fromStation;
    const to = slot?.toStationCode || slot?.toStation;
    if (!from && !to) return;
    const travelClass = normalize(slot.travelClass?.match(/\(([A-Z0-9]{2})\)\s*$/i)?.[1] ?? slot.travelClass);
    const quota = Object.keys(quotas).find((code) =>
      [code, normalize(quotas[code])].includes(normalize(slot.quota)));
    const journey = {...newJourney(), title: "Journey " + (index + 1), from: from ?? "", to: to ?? "",
      date: isoDay(slot.journeyDate), train: String(slot.trainNumber ?? ""),
      travelClass: Object.hasOwn(classes, travelClass) ? travelClass : "", quota: quota ?? "GN",
      mobile: prefs.mobileNumber ?? "", payment: payment[normalize(prefs.paymentMode)] ?? "",
      insurance: prefs.noInsurance === true ? "no" : prefs.noInsurance === false ? "yes" : "",
      confirmed: Boolean(prefs.confirmBerthsOnly), autoUpgrade: Boolean(prefs.autoUpgrade)};
    if (profile.activeJourneyIndex === index) data.journeyId = journey.id;
    data.journeys.push(journey);
  });
  const groups = [{name: "Current passengers", passengers: profile?.passengers}, ...(Array.isArray(savedGroups) ? savedGroups : [])];
  for (const group of groups) {
    const persons = group?.passengers?.filter((person) => String(person?.name ?? "").trim()).map(passenger);
    if (persons?.length) data.parties.push({...newParty(), title: String(group.name || "Saved passengers"),
      passengers: persons.slice(0, 6)});
  }
  data.journeyId ||= data.journeys[0]?.id ?? "";
  data.partyId = data.parties[0]?.id ?? "";
  return {version: 1, mode: "local", revision: crypto.randomUUID(), data, legacyLogin: Boolean(oldLogin(profile))};
}
