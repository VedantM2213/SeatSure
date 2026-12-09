import { Suspense } from "react";
import Link from "next/link";
import EventCard from "@/components/EventCard";
import Button from "@/components/Button";
import { getEvents } from "@/lib/events";
import { formatDate, formatPrice } from "@/lib/format";

export default function HomePage() {
  return (
    <main>
      {/* Hero: headline on the left, featured event on the right */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-12 pt-16 lg:grid-cols-2 lg:pt-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold text-success">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-success" />
            Live seat maps for every event
          </p>
          <h1 className="mt-6 text-6xl font-bold leading-[0.95] sm:text-7xl lg:text-8xl">
            Every seat.
            <br />
            Sure.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-soft">
            Concerts, comedy, talks and more across Mumbai. Pick the exact seat you want, right from the venue map.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="#events" size="lg">
              Browse events
            </Button>
            <Button href="/my-bookings" size="lg" variant="outline">
              My tickets
            </Button>
          </div>
        </div>

        <Suspense fallback={<div className="h-[420px] animate-pulse rounded-[28px] bg-line" />}>
          <FeaturedEvent />
        </Suspense>
      </section>

      {/* All events */}
      <section id="events" className="mx-auto max-w-7xl scroll-mt-24 px-6 py-12">
        <h2 className="text-4xl font-bold">Upcoming in Mumbai</h2>
        <Suspense fallback={<EventsSkeleton />}>
          <EventList />
        </Suspense>
      </section>
    </main>
  );
}

// The big dark card in the hero: the first event in the list
async function FeaturedEvent() {
  const events = await getEvents();
  const featured = events?.[0];

  if (!featured) {
    return null;
  }

  return (
    <Link
      href={`/events/${featured.id}`}
      className="group relative flex min-h-[420px] flex-col justify-between overflow-hidden rounded-[28px] bg-ink p-8 text-white"
    >
      <div aria-hidden="true" className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-brand" />
      <div aria-hidden="true" className="absolute right-20 top-40 h-36 w-36 rounded-full border-2 border-sun" />

      <span className="relative self-start rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold">Featured</span>

      <div className="relative">
        <p className="font-display text-5xl font-bold leading-none tracking-tight">{featured.title}</p>
        <p className="mt-4 text-white/75">
          {formatDate(featured.event_date)} · {featured.venue}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-2xl font-bold">{formatPrice(featured.price)}</p>
          <span className="rounded-xl bg-white px-5 py-3 font-semibold text-ink transition group-hover:bg-sun">
            Book seats →
          </span>
        </div>
      </div>
    </Link>
  );
}

// The grid of event cards
async function EventList() {
  const events = await getEvents();

  if (events === null) {
    return <p className="mt-8 text-brand-dark">Could not load events. Please try again later.</p>;
  }

  if (events.length === 0) {
    return <p className="mt-8 text-muted">No events yet. Check back soon!</p>;
  }

  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event, index) => (
        <EventCard key={event.id} event={event} index={index} />
      ))}
    </div>
  );
}

// Grey placeholder cards shown while the events load
function EventsSkeleton() {
  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((n) => (
        <div key={n} className="h-96 animate-pulse rounded-3xl bg-line" />
      ))}
    </div>
  );
}