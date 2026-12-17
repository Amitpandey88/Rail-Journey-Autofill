const legacyRecord = "irctc_user_data";
const bookingRecord = "irctc_booking_v2";
const preferencesRecord = "irctc_preferences";
let keyPromise;

function openVault() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("rail-journey-profile-vault", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadKey() {
  const db = await openVault();
  try {
    // Create the candidate before starting the transaction so it stays active.
    const candidate = await crypto.subtle.generateKey({name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("keys", "readwrite");
      const store = transaction.objectStore("keys");
      const request = store.get("booking");
      let key;
      request.onsuccess = () => {
        key = request.result ?? candidate;
        if (!request.result) store.put(key, "booking");
      };
      transaction.oncomplete = () => resolve(key);
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not open the profile key."));
    });
  } finally {
    db.close();
  }
}

function profileKey() {
  keyPromise ??= loadKey().catch((error) => {
    keyPromise = undefined;
    throw error;
  });
  return keyPromise;
}

const encode = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
const decode = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

export async function readProfile() {
  const values = await chrome.storage.local.get([bookingRecord, legacyRecord, preferencesRecord]);
  const encrypted = values[bookingRecord];
  if (encrypted) {
    const plaintext = await crypto.subtle.decrypt(
      {name: "AES-GCM", iv: decode(encrypted.iv)},
      await profileKey(), decode(encrypted.data)
    );
    return {data: JSON.parse(new TextDecoder().decode(plaintext)), legacyLocked: false};
  }

  const legacy = values[legacyRecord];
  if (legacy?.isEncrypted) return {data: null, legacyLocked: true};
  const data = legacy?.data;
  if (!data) return {data: null, legacyLocked: false};
  return {data: {...data, preferences: {...data.preferences, ...values[preferencesRecord]}}, legacyLocked: false};
}

export async function saveProfile(data) {
  if (!data?.journeyDetails || !data.preferences) throw new Error("No booking profile to save.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const cipher = await crypto.subtle.encrypt({name: "AES-GCM", iv}, await profileKey(), plaintext);
  await chrome.storage.local.set({[bookingRecord]: {iv: encode(iv), data: encode(new Uint8Array(cipher))}});
  // Remove old plaintext only after the replacement is safely stored.
  const previous = await chrome.storage.local.get(legacyRecord);
  const obsolete = [preferencesRecord];
  if (!previous[legacyRecord]?.isEncrypted) obsolete.push(legacyRecord);
  await chrome.storage.local.remove(obsolete);
}
