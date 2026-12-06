import EventCard from "@/components/EventCard";
import { API_URL } from "@/lib/api";

export default async function HomePage() {
  const res = await fetch(`${API_URL}/api/events`, { cache: "no-store" });

  if (!res.ok) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <p className="text-red-700">Could not load events. Please try again later.</p>
      </main>
    );
  }

  const events = await res.json();

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <p className="text-sm font-semibold uppercase tracking-wider text-orange-700">
        Mumbai · {events.length} upcoming events
      </p>
      <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Find your next event.</h1>
      <p className="mt-3 text-lg text-stone-600">Pick an event and choose your exact seat.</p>

      {events.length === 0 ? (
        <p className="mt-10 text-stone-600">No events yet. Check back soon!</p>
      ) : (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </main>
  );
}