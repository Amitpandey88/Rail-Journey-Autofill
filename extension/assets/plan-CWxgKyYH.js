const storage = () => chrome.storage.local;
const autofillKey = "irctc_auto_fill_enabled";
const passengerProfilesKey = "irctc_passenger_profiles";

async function request(type, data) {
  const result = await chrome.runtime.sendMessage({type, data});
  if (!result?.success) throw new Error(result?.error || "The browser profile could not be accessed.");
  return result;
}

export const readBookingProfile = () => request("READ_BOOKING_PROFILE");
export const saveBookingProfile = (data) => request("SAVE_BOOKING_PROFILE", data);
export const readSavedLogin = async () => (await request("READ_SAVED_LOGIN")).preferences;

export async function readAutofill() {
  return (await storage().get(autofillKey))[autofillKey] ?? false;
}

export function saveAutofill(enabled) {
  return storage().set({[autofillKey]: enabled});
}

export async function readPassengerProfiles() {
  return (await storage().get(passengerProfilesKey))[passengerProfilesKey] ?? [];
}

export async function savePassengerProfile(profile) {
  const profiles = await readPassengerProfiles();
  await storage().set({[passengerProfilesKey]: [...profiles.filter(({id}) => id !== profile.id), profile]});
}

export async function deletePassengerProfile(profileId) {
  const profiles = await readPassengerProfiles();
  await storage().set({[passengerProfilesKey]: profiles.filter(({id}) => id !== profileId)});
}

export function moduleDefault(module) {
  return module?.__esModule && Object.prototype.hasOwnProperty.call(module, "default") ? module.default : module;
}
