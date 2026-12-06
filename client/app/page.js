import { Suspense } from "react";
import EventCard from "@/components/EventCard";
import { API_URL } from "@/lib/api";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <p className="text-sm font-semibold uppercase tracking-wider text-orange-700">
        Mumbai · Upcoming events
      </p>
      <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Find your next event.</h1>
      <p className="mt-3 text-lg text-stone-600">Pick an event and choose your exact seat.</p>

      <Suspense fallback={<EventsSkeleton />}>
        <EventList />
      </Suspense>
    </main>
  );
}

// Fetches the events. Wrapped in Suspense above, so the rest of the page shows instantly.
async function EventList() {
  let events;

  try {
    const res = await fetch(`${API_URL}/api/events`, { cache: "no-store" });
    if (!res.ok) throw new Error("Bad response");
    events = await res.json();
  } catch (err) {
    return <p className="mt-10 text-red-700">Could not load events. Please try again later.</p>;
  }

  if (events.length === 0) {
    return <p className="mt-10 text-stone-600">No events yet. Check back soon!</p>;
  }

  return (
    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <EventCard key={event.id} event={event} />
      ))}
    </div>
  );
}

// Grey placeholder cards shown while the events load
function EventsSkeleton() {
  return (
    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((n) => (
        <div key={n} className="h-72 animate-pulse rounded-2xl bg-stone-200" />
      ))}
    </div>
  );
}