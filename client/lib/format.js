// "2027-01-20" → "Wed, 20 Jan 2027"
export function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "2027-01-20" → { month: "JAN", day: "20" }
export function dateParts(dateString) {
  const date = new Date(dateString);
  return {
    month: date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }).toUpperCase(),
    day: date.toLocaleDateString("en-IN", { day: "2-digit", timeZone: "UTC" }),
  };
}

// 0 → "Free", 1500 → "₹1,500"
export function formatPrice(price) {
  if (price === 0) return "Free";
  return "₹" + price.toLocaleString("en-IN");
}


// "19:30:00" → "7:30 PM"
export function formatTime(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

// "talks" → "Talks"
const CATEGORY_LABELS = {
  music: "Music",
  comedy: "Comedy",
  theatre: "Theatre",
  sports: "Sports",
  talks: "Talks",
  other: "Event",
};

export function formatCategory(category) {
  return CATEGORY_LABELS[category] ?? "Event";
}