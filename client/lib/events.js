import { cache } from "react";
import { API_URL } from "@/lib/api";

// Fetch all events once per page request.
// cache() means: if two components ask for events during the same request,
// the API is only called once and both get the same result.
export const getEvents = cache(async (query) => {
  const url = query
    ? `${API_URL}/api/events?q=${encodeURIComponent(query)}`
    : `${API_URL}/api/events`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
});