import { cache } from "react";
import { API_URL } from "@/lib/api";

// Fetch all events once per page request.
// cache() means: if two components ask for events during the same request,
// the API is only called once and both get the same result.
export const getEvents = cache(async (query) => {
  const url = query
    ? `${API_URL}/api/events?when=upcoming&q=${encodeURIComponent(query)}`
    : `${API_URL}/api/events?when=upcoming`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
});



// Events for the Explore page. queryString is ready-made, like "category=music&sort=price&limit=13"
export const searchEvents = cache(async (queryString) => {
  try {
    const res = await fetch(`${API_URL}/api/events?${queryString}`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
});