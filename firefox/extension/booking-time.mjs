export function isoDay(value) {
  const text = String(value ?? "").trim();
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(text);
  const year = parts?.[3].length === 2 ? String(Number(parts[3]) + (Number(parts[3]) >= 50 ? 1900 : 2000)) : parts?.[3];
  const iso = parts ? [year, parts[2].padStart(2, "0"), parts[1].padStart(2, "0")].join("-") : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const date = new Date(iso + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : "";
}

export function bookingTime(date, time) {
  const day = isoDay(date);
  const value = String(time ?? "");
  if (!day || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return null;
  return Date.parse(day + "T" + (value.length === 5 ? value + ":00" : value) + "+05:30");
}

export function bookingTimeLabel(timestamp) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium", hour12: false
  }).format(timestamp) + " IST";
}
