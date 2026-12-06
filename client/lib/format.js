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